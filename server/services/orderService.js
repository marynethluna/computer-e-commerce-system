/**
 * Order state machine (DB layer). Every status / payment / inventory change goes through here:
 *   • rules come from services/orderLifecycle.js (invalid transitions are rejected with 409)
 *   • each operation runs in ONE Mongo transaction: the order document + product stock change together,
 *     and concurrent requests (e.g. two admins clicking Confirm) conflict → the retry sees the new state and fails cleanly
 *   • every change is logged with a timestamp and the responsible user (status_history / activity)
 *   • notifications are sent only after the transaction committed
 */
import mongoose from 'mongoose';
import Order from '../models/Order.js';
import Admin from '../models/Admin.js';
import * as inv from './inventoryService.js';
import * as promos from './promoService.js';
import * as L from './orderLifecycle.js';
import { notifyAdmin, notifyCustomer } from '../helpers/notify.js';
import { settings } from '../config/settings.js';

import { OrderError } from './errors.js';
import * as pay from './paymentService.js';
import * as refunds from './refundService.js';
import { deliveryEta, etaText, serviceName } from './deliveryEta.js';


export { OrderError };

export const SYSTEM = { type: 'system', name: 'System' };
const PAY = { cod: 'Cash on Delivery', gcash: 'GCash', maya: 'Maya', bank_transfer: 'Bank Transfer' };
const peso = (n) => `₱${Number(n || 0).toLocaleString('en-PH', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
const now = () => new Date();
const clean = (v, max = 500) => String(v ?? '').trim().replace(/\s+/g, ' ').slice(0, max);
const customerLink = (o) => `/orders/${o.order_number}`;
const adminLink = (o) => `/admin/orders?search=${o.order_number}`;

/* ───────── actors ───────── */
export async function adminActor(req) {
  const a = await Admin.findById(req.session.admin_id, { first_name: 1, last_name: 1 }).lean();
  return { type: 'admin', id: req.session.admin_id, name: a ? `${a.first_name} ${a.last_name || ''}`.trim() : 'Store admin' };
}
export const customerActor = (req) => ({ type: 'customer', id: req.session.user_id, name: [req.session.first_name, req.session.last_name].filter(Boolean).join(' ') || 'Customer' });

/* ───────── helpers ───────── */
function setStatus(o, to, actor, note = '') {
  const chk = L.checkTransition(o, to, actor.type);
  if (!chk.ok) throw new OrderError(chk.message, 409);
  o.status = to;
  o.status_history.push({ status: to, at: now(), note: clean(note, 300), actor_type: actor.type, actor_name: actor.name });
}
function log(o, action, message, actor) {
  o.activity.push({ action, message: clean(message, 400), at: now(), actor_type: actor.type, actor_name: actor.name });
}

/** Load → mutate → save inside one transaction. Returns the committed order document. */
async function mutate(filter, fn) {
  let order;
  let out;
  await mongoose.connection.transaction(async (session) => {
    const doc = await Order.findOne(filter).session(session);
    if (!doc) throw new OrderError('Order not found.', 404);
    out = await fn(doc, session);
    await doc.save({ session });
    order = doc;
  });
  return { order, out };
}

/** Delivery date (manual entry allowed, never in the future / before shipment). COD stays pending until collectCod(). */
function markDelivered(o, actor, by, at = now()) {
  o.delivered_at = at;
  o.delivered_by = by;
  o.auto_confirm_at = new Date(new Date(at).getTime() + settings.autoCompleteDays * 864e5);
  if (o.payment_method === 'cod' && o.payment_status === 'cod_pending') log(o, 'cod_awaiting', `Cash on Delivery: ${peso(o.total)} awaiting collection confirmation by the store.`, SYSTEM);
}

/** Optional manual event date from the admin (YYYY-MM-DD or datetime, Philippine time). */
function eventDate(v, { notBefore = null, label = 'date' } = {}) {
  if (v === undefined || v === null || v === '') return now();
  const raw = String(v).trim();
  const d = new Date(/^\d{4}-\d{2}-\d{2}$/.test(raw) ? `${raw}T12:00:00+08:00` : /[zZ]|[+-]\d{2}:?\d{2}$/.test(raw) ? raw : `${raw}+08:00`);
  if (Number.isNaN(d.getTime())) throw new OrderError(`Enter a valid ${label}.`);
  if (d.getTime() > Date.now() + 5 * 60e3) throw new OrderError(`The ${label} cannot be in the future.`);
  if (notBefore && d < new Date(new Date(notBefore).getTime() - 864e5)) throw new OrderError(`The ${label} cannot be before ${new Date(notBefore).toDateString()}.`);
  return /^\d{4}-\d{2}-\d{2}$/.test(raw) && raw === new Date().toISOString().slice(0, 10) ? now() : d;
}

/** Shared cancellation: status + reason + responsible party + stock back + refund if money was received. */
async function cancelCore(o, session, actor, by, reason) {
  setStatus(o, 'cancelled', actor, reason);
  o.cancelled_at = now();
  o.cancellation_reason = reason;
  o.cancelled_by = by;
  o.cancelled_by_name = actor.name;
  if (await inv.release(o, session, actor, `Order ${o.order_number} cancelled`)) log(o, 'inventory_released', 'Reserved stock returned to inventory.', SYSTEM);
  const code = await promos.restore(o, session);
  if (code) log(o, 'voucher_returned', `Promo code ${code} returned to the customer and its use released.`, SYSTEM);
  // Money received (or being verified) → refund RECORD; the order stays paid until the refund is completed
  const refund = L.needsRefund(o) ? await refunds.openForCancellation(o, session, SYSTEM, reason) : null;
  o.$locals.refund = refund;
  if (refund) {
    log(o, 'refund_opened', `Refund ${refund.refund_number} of ${peso(refund.amount)} opened (${refund.status === 'approved' ? 'approved – to be sent' : 'waiting for payment verification'}).`, SYSTEM);
  } else if (['unpaid', 'cod_pending', 'failed'].includes(o.payment_status)) {
    if (o.payment_status === 'cod_pending') await pay.voidPending(o, session, actor, `Order cancelled: ${reason}`);
    o.payment_status = 'voided';
  }
  if (o.cancel_request?.status === 'pending') {
    o.cancel_request.status = 'approved';
    o.cancel_request.responded_at = now();
    o.cancel_request.responded_by = actor.name;
  }
}

const refundLine = (o) => {
  const r = o.$locals?.refund;
  if (!r) return '';
  return r.status === 'approved' ? ` A refund of ${peso(r.amount)} to your ${PAY[o.payment_method]} account has been approved (${r.refund_number}).` : ` If your payment is confirmed, ${peso(r.amount)} will be refunded (${r.refund_number}).`;
};

/* ───────── checkout helpers ───────── */
/** Initial payment fields for a new order. */
export function initialPayment(method) {
  if (L.ONLINE_METHODS.includes(method)) return { payment_status: 'unpaid', payment_deadline: new Date(Date.now() + settings.paymentDeadlineHours * 3600e3) };
  return { payment_status: 'cod_pending', payment_deadline: null };
}
export { reserve as reserveStock, StockError } from './inventoryService.js';

/* ───────── customer operations ───────── */
/**
 * Customer payment: the receipt reference of a transfer to the store account (manual verification), or – when
 * settings.paymentSimulation is on – a clearly labelled SIMULATED payment. Both stay pending until an admin
 * confirms them; nothing is marked paid here.
 */
export async function submitPayment(orderNumber, userId, actor, reference, { simulate = false } = {}) {
  const simulated = Boolean(simulate);
  if (simulated && !settings.paymentSimulation) throw new OrderError('The payment simulator is turned off.', 403);
  const ref = simulated ? pay.simulatedReference() : String(reference ?? '').trim().toUpperCase();
  if (!simulated && !/^[A-Z0-9-]{6,30}$/.test(ref)) throw new OrderError('Enter the transaction reference number from your payment receipt (6–30 letters or digits).');
  if (!simulated && ref.startsWith('SIM-')) throw new OrderError('That looks like a simulator reference. Enter the reference from your real payment receipt.');
  const { order } = await mutate({ order_number: orderNumber, user_id: userId }, async (o, session) => {
    if (!L.isOnline(o)) throw new OrderError('This order is paid with Cash on Delivery.');
    if (o.status === 'cancelled') throw new OrderError('This order has been cancelled.', 409);
    if (o.payment_status === 'verifying') throw new OrderError('Your payment was already submitted and is being verified.', 409);
    if (!L.CAN_PAY.includes(o.payment_status)) throw new OrderError('This order is already paid.', 409);
    if (o.payment_deadline && o.payment_deadline < now()) throw new OrderError('The payment deadline has passed. This order will be cancelled automatically.', 409);
    await pay.submit(o, session, actor, { reference: ref, simulated, account: o.payment_account });
    o.payment_submitted_at = now();
    // online orders: the same-day clock starts when the customer pays
    if (o.eta) {
      const e = deliveryEta({ now: o.payment_submitted_at, method: o.delivery_method, province: o.delivery_province, city: o.delivery_city, slot: o.delivery_method === 'pickup' ? '' : o.preferred_delivery_time });
      if (+new Date(o.eta.by) !== +e.by) log(o, 'eta_updated', `Delivery estimate re-timed at payment: ${serviceName(e)} · ${etaText(e)}`, actor);
      o.eta = { ...e, awaiting_payment: false };
    }
    o.payment_note = '';
    log(o, 'payment_submitted', `${simulated ? 'SIMULATED ' : ''}${PAY[o.payment_method]} payment submitted · ref ${ref} · ${peso(o.total)}`, actor);
  });
  await notifyAdmin('payment', `${simulated ? 'Simulated payment' : 'Payment'} submitted for ${order.order_number}`, `${PAY[order.payment_method]} ref ${ref} · ${peso(order.total)} – please verify.${simulated ? ' (SIMULATED – no money moved)' : ''}`, { customer_name: order.customer_name, link: adminLink(order) });
  await notifyCustomer(order.user_id, 'payment', `Payment submitted for ${order.order_number}`, 'We are verifying your payment. Your order moves to To Ship once it is confirmed.', customerLink(order));
  const when = order.eta ? ` ${serviceName(order.eta)}${order.eta.method === 'pickup' ? '' : ' delivery'}: ${etaText(order.eta)}.` : '';
  return { order, message: `Payment submitted. We’ll verify it shortly – usually within an hour during store hours.${when}` };
}

export async function customerCancel(orderNumber, userId, actor, reason) {
  const why = clean(reason, 255);
  if (why.length < 3) throw new OrderError('Please choose a reason for cancelling.');
  const { order, out: mode } = await mutate({ order_number: orderNumber, user_id: userId }, async (o, session) => {
    const m = L.customerCancelMode(o);
    if (m === 'cancel') await cancelCore(o, session, actor, 'customer', why);
    else if (m === 'request') {
      o.set('cancel_request', { status: 'pending', reason: why, requested_at: now(), response: '', responded_at: null, responded_by: '' });
      log(o, 'cancel_requested', `Cancellation requested: ${why}`, actor);
    } else if (o.cancel_request?.status === 'pending') throw new OrderError('You already sent a cancellation request. The seller will respond shortly.', 409);
    else if (o.status === 'cancelled') throw new OrderError('This order is already cancelled.', 409);
    else throw new OrderError('This order has already been shipped and can no longer be cancelled. You can request a return once it is delivered.', 409);
    return m;
  });
  if (mode === 'cancel') {
    await notifyAdmin('order', `Order ${order.order_number} cancelled by customer`, why, { customer_name: order.customer_name, link: adminLink(order) });
    await notifyCustomer(order.user_id, 'order', `Order ${order.order_number} cancelled`, `You cancelled this order.${refundLine(order)}`, customerLink(order));
    return { order, message: `Your order has been cancelled.${refundLine(order)}` };
  }
  await notifyAdmin('order', `Cancellation request for ${order.order_number}`, why, { customer_name: order.customer_name, link: adminLink(order) });
  return { order, message: 'Cancellation request sent. The seller will approve or decline it shortly.' };
}

export async function confirmReceived(orderNumber, userId, actor) {
  const { order } = await mutate({ order_number: orderNumber, user_id: userId }, async (o) => {
    if (o.status === 'completed') throw new OrderError('You already confirmed this order.', 409);
    if (!L.canConfirmReceived(o)) throw new OrderError(o.status === 'cancelled' ? 'This order was cancelled.' : 'You can confirm receipt once your order is out for delivery (or ready for pick-up).', 409);
    if (o.status !== 'delivered') {
      setStatus(o, 'delivered', actor, 'Receipt confirmed by the customer');
      // the customer's confirmation never marks COD as paid – the store confirms the collection
      markDelivered(o, actor, o.delivery_method === 'pickup' ? 'pickup' : 'customer');
      if (o.delivery_method !== 'pickup') o.tracking_events.push({ stage: 'delivered', note: 'Delivery confirmed by the customer', at: now(), actor_name: actor.name });
    }
    setStatus(o, 'completed', actor, 'Order received – confirmed by the customer');
    confirmReceipt(o, 'customer', actor);
  });
  return { order, message: `Thanks for confirming! You can now rate the items. Return/refund requests are open until ${fmtDeadline(order.return_deadline)}.` };
}

/** Official receipt confirmation → To Review; starts the return/refund period. */
function confirmReceipt(o, by, actor) {
  const at = now();
  o.completed_at = at;
  o.received_at = at;
  o.received_by = by;
  o.auto_confirm_at = null;
  o.return_deadline = new Date(at.getTime() + settings.returnWindowDays * 864e5);
  const why = { auto: `Confirmed automatically – no confirmation ${settings.autoCompleteDays} days after delivery`, store: 'Picked up at the store and paid – confirmed by the store' }[by] || 'Customer confirmed the order was received';
  log(o, 'received', `${why}. Return/refund period open until ${fmtDeadline(o.return_deadline)}.`, actor);
}

/**
 * Store pick-up: once the store has handed the items over (status delivered = picked up) AND the payment is settled
 * (cash collected at the counter, or an online payment already verified), the order is complete right away – it
 * counts as revenue immediately and the customer does not need to tap "Order received". Returns true if completed.
 */
function completePickupIfPaid(o, actor) {
  if (o.delivery_method !== 'pickup' || o.status !== 'delivered' || !['paid', 'partially_refunded'].includes(o.payment_status)) return false;
  setStatus(o, 'completed', actor, 'Picked up and paid at the store');
  confirmReceipt(o, 'store', actor);
  return true;
}
const pickupDoneNote = (order) => [`Order ${order.order_number} picked up – thank you!`, `Your order is complete. You can now rate your items. Return/refund requests are open until ${fmtDeadline(order.return_deadline)}.`];
const fmtDeadline = (d) => (d ? new Date(d).toLocaleString('en-PH', { timeZone: 'Asia/Manila', month: 'short', day: 'numeric', year: 'numeric', hour: 'numeric', minute: '2-digit' }) : '—');


/* ───────── seller (admin) operations ───────── */
export async function confirmOrder(id, actor) {
  let order;
  try {
    ({ order } = await mutate({ _id: id }, async (o, session) => {
      if (o.status !== 'pending') throw new OrderError(o.status === 'cancelled' ? 'This order was cancelled.' : 'This order has already been confirmed.', 409);
      setStatus(o, 'preparing', actor, 'Accepted by the seller');
      await inv.commit(o, session, actor);
      o.confirmed_at = now();
      log(o, 'confirmed', 'Order accepted; stock committed and preparation started.', actor);
    }));
  } catch (e) {
    if (e instanceof inv.StockError) {
      const o = await Order.findById(id, { order_number: 1, customer_name: 1 }).lean();
      await notifyAdmin('stock', `Insufficient stock for ${o?.order_number || 'an order'}`, e.message, { customer_name: o?.customer_name, link: o ? `/admin/orders?search=${o.order_number}` : '' });
      throw new OrderError(`Cannot confirm – ${e.message} Restock or cancel the order.`, 409);
    }
    throw e;
  }
  await notifyCustomer(order.user_id, 'order', `Order ${order.order_number} confirmed`, 'The seller accepted your order and is now preparing it.', customerLink(order));
  return { order, message: `Order ${order.order_number} confirmed and moved to Preparing.` };
}

export async function sellerCancel(id, actor, reason) {
  const why = clean(reason, 255);
  if (why.length < 5) throw new OrderError('Please give the customer a reason (at least 5 characters).');
  const { order } = await mutate({ _id: id }, async (o, session) => {
    if (!L.PRE_SHIPMENT.includes(o.status)) throw new OrderError(o.status === 'cancelled' ? 'This order is already cancelled.' : 'Shipped orders cannot be cancelled. The customer can request a return after delivery.', 409);
    await cancelCore(o, session, actor, 'seller', why);
  });
  await notifyCustomer(order.user_id, 'order', `Order ${order.order_number} was cancelled by the seller`, `${why}.${refundLine(order)}`, customerLink(order));
  const r = order.$locals?.refund;
  return { order, message: `Order ${order.order_number} cancelled.${r ? ` Refund ${r.refund_number} (${peso(r.amount)}) was opened – process it under Refunds.` : ''}` };
}

export async function verifyPayment(id, actor, approve, note) {
  const reason = clean(note, 255);
  if (!approve && reason.length < 5) throw new OrderError('Tell the customer why the payment could not be verified.');
  const { order, out: p } = await mutate({ _id: id }, async (o, session) => {
    if (o.payment_status !== 'verifying') throw new OrderError('There is no submitted payment waiting for verification.', 409);
    const payment = await pay.confirm(o, session, actor, approve, reason);
    const sim = payment.simulated ? 'SIMULATED ' : '';
    if (approve) log(o, 'payment_verified', `${sim}${PAY[o.payment_method]} payment confirmed · ref ${payment.reference}`, actor);
    else {
      o.payment_note = reason;
      if (o.status !== 'cancelled') o.payment_deadline = new Date(Math.max(o.payment_deadline?.getTime() || 0, Date.now() + settings.paymentRetryHours * 3600e3));
      log(o, 'payment_rejected', `${sim}Payment ref ${payment.reference} failed verification: ${reason}`, actor);
    }
    if (o.status === 'cancelled') {
      const r = await refunds.onPaymentDecision(o, session, actor, approve);
      if (r) log(o, approve ? 'refund_approved' : 'refund_rejected', `Refund ${r.refund_number}: ${approve ? 'approved after payment verification' : r.rejection_reason}`, actor);
    }
    return payment;
  });
  const cancelled = order.status === 'cancelled';
  if (approve) await notifyCustomer(order.user_id, 'payment', `Payment received for ${order.order_number}`, `We confirmed your ${PAY[order.payment_method]} payment of ${peso(p.amount)}.${cancelled ? ' Because the order was cancelled, the refund is now approved.' : ''}`, customerLink(order));
  else await notifyCustomer(order.user_id, 'payment', `Payment for ${order.order_number} could not be verified`, cancelled ? `${reason}.` : `${reason}. Please check the reference and pay again before the deadline.`, customerLink(order));
  return { order, message: approve ? (cancelled ? 'Payment verified – the cancellation refund is now approved.' : 'Payment verified. The order can now be confirmed.') : 'Payment marked as failed; the customer was asked to pay again.' };
}

export async function updatePreparation(id, actor, { inventory_verified, packed, note }) {
  const { order } = await mutate({ _id: id }, async (o, session) => {
    if (o.status !== 'preparing') throw new OrderError('Only orders in Preparing can be updated.', 409);
    const p = o.preparation;
    if (inventory_verified === true && !p.inventory_verified_at) {
      await inv.commit(o, session, actor); // no-op when already committed – never deducts twice
      p.inventory_verified_at = now();
      log(o, 'inventory_verified', 'Inventory verified – all items on hand.', actor);
    } else if (inventory_verified === false && p.inventory_verified_at) {
      p.inventory_verified_at = null;
      p.packed_at = null;
      log(o, 'inventory_unverified', 'Inventory check reopened.', actor);
    }
    if (packed === true && !p.packed_at) {
      if (!p.inventory_verified_at) throw new OrderError('Verify the inventory before marking the items as packed.');
      p.packed_at = now();
      log(o, 'packed', 'All items packed.', actor);
    } else if (packed === false && p.packed_at) {
      p.packed_at = null;
      log(o, 'unpacked', 'Packing reopened.', actor);
    }
    const n = clean(note, 300);
    if (note !== undefined && n !== p.note) {
      p.note = n;
      if (n) log(o, 'progress', n, actor);
    }
    p.updated_at = now();
  });
  return { order, message: 'Preparation progress saved.' };
}

export async function markReady(id, actor) {
  const { order } = await mutate({ _id: id }, async (o) => {
    setStatus(o, 'ready_to_ship', actor, o.delivery_method === 'pickup' ? 'Ready for pick-up' : 'Packed and ready for courier hand-over');
  });
  if (order.delivery_method === 'pickup')
    await notifyCustomer(order.user_id, 'shipping', `Order ${order.order_number} is ready for pick-up`, 'Your order is packed and waiting at our Trece Martires store (daily 9 AM – 8 PM).', customerLink(order));
  return { order, message: order.delivery_method === 'pickup' ? 'Marked ready for pick-up. The customer was notified.' : 'Marked Ready to Ship. Arrange the shipment next.' };
}

export async function arrangeShipment(id, actor, b = {}) {
  const courier = clean(b.courier, 40);
  const tracking = String(b.tracking_number ?? '').trim();
  const details = clean(b.details, 300);
  const eta = b.estimated_delivery ? new Date(`${String(b.estimated_delivery).slice(0, 10)}T18:00:00+08:00`) : null;
  if (courier.length < 2) throw new OrderError('Please choose or enter the courier.');
  if (!/^\d{4,12}$/.test(tracking)) throw new OrderError('The tracking number must be numbers only (up to 12 digits).');
  if (eta && (Number.isNaN(eta.getTime()) || eta < new Date(Date.now() - 864e5))) throw new OrderError('The estimated delivery date cannot be in the past.');
  const { order, out: edit } = await mutate({ _id: id }, async (o) => {
    if (o.delivery_method === 'pickup') throw new OrderError('Store pick-up orders do not need a shipment.');
    if (!['ready_to_ship', ...L.SHIPPING_STATUSES].includes(o.status)) throw new OrderError('Shipments can be arranged once the order is Ready to Ship.', 409);
    const wasSet = Boolean(o.shipment.tracking_number);
    Object.assign(o.shipment, { courier, tracking_number: tracking, details, estimated_delivery: eta });
    if (!o.shipment.arranged_at) o.shipment.arranged_at = now();
    log(o, wasSet ? 'shipment_updated' : 'shipment_arranged', `${courier} · tracking ${tracking}${eta ? ` · ETA ${eta.toDateString()}` : ''}`, actor);
    return wasSet && o.status !== 'ready_to_ship';
  });
  if (edit) await notifyCustomer(order.user_id, 'shipping', `Tracking updated for ${order.order_number}`, `${courier} · ${tracking}`, customerLink(order));
  return { order, message: 'Shipment details saved.' };
}

export async function markShipped(id, actor, b = {}) {
  const { order } = await mutate({ _id: id }, async (o) => {
    const at = eventDate(b.shipped_at, { notBefore: o.confirmed_at || o.created_at, label: 'shipment date' });
    setStatus(o, 'shipped', actor, `Handed over to ${o.shipment.courier}`);
    o.shipment.shipped_at = at;
    o.tracking_events.push({ stage: 'shipped', note: `Parcel handed over to ${o.shipment.courier}`, location: 'HEXORA TECH, Trece Martires City', at, actor_name: actor.name, source: 'manual' });
  });
  await notifyCustomer(order.user_id, 'shipping', `Order ${order.order_number} has shipped`, `${order.shipment.courier} · tracking ${order.shipment.tracking_number}${order.shipment.estimated_delivery ? ` · arriving by ${order.shipment.estimated_delivery.toDateString()}` : ''}`, customerLink(order));
  return { order, message: `Order ${order.order_number} marked as shipped. The customer was notified.` };
}

/** Manual courier updates (no courier API): in_transit (repeatable with a new location), out_for_delivery, delivered. Pick-up: delivered = picked up. */
export async function trackingUpdate(id, actor, b = {}) {
  const stage = String(b.stage || '');
  if (!['in_transit', 'out_for_delivery', 'delivered'].includes(stage)) throw new OrderError('Choose a shipping status.');
  const location = clean(b.location, 120);
  const note = clean(b.note, 200);
  const collect = stage === 'delivered' && (b.cod_collected === true || b.cod_collected === 'true');
  const { order, out: changed } = await mutate({ _id: id }, async (o, session) => {
    const pickup = o.delivery_method === 'pickup';
    const at = eventDate(b.at, { notBefore: o.shipment?.shipped_at || o.confirmed_at || o.created_at, label: stage === 'delivered' ? 'delivery date' : 'update date' });
    const sameTransit = stage === 'in_transit' && o.status === 'in_transit';
    if (!sameTransit) setStatus(o, stage, actor, note || location);
    if (!pickup) o.tracking_events.push({ stage, location, note, at, actor_name: actor.name, source: 'manual' });
    if (stage === 'delivered') markDelivered(o, actor, pickup ? 'pickup' : 'courier', at);
    if (collect && o.payment_status === 'cod_pending') {
      await pay.collectCod(o, session, actor, { note: pickup ? 'paid at the store on pick-up' : 'collected by the courier on delivery' });
      log(o, 'cod_collected', `${peso(o.total)} Cash on Delivery collection confirmed${pickup ? ' (paid at the store)' : ''}.`, actor);
    }
    if (sameTransit) log(o, 'tracking', `In transit${location ? ` · ${location}` : ''}${note ? ` · ${note}` : ''}`, actor);
    if (stage === 'delivered') completePickupIfPaid(o, actor);
    return !sameTransit;
  });
  if (changed && order.received_by === 'store' && order.status === 'completed') {
    const [t, m] = pickupDoneNote(order);
    await notifyCustomer(order.user_id, 'order', t, m, customerLink(order));
    return { order, message: `Order ${order.order_number} picked up and paid – completed and counted in revenue.` };
  }
  if (changed && stage === 'out_for_delivery') await notifyCustomer(order.user_id, 'shipping', `Order ${order.order_number} is out for delivery`, `Our courier ${order.shipment.courier} will deliver it today. Please keep your phone nearby.`, customerLink(order));
  if (stage === 'delivered')
    await notifyCustomer(order.user_id, 'shipping', `Order ${order.order_number} ${order.delivery_method === 'pickup' ? 'picked up' : 'delivered'}`, order.delivery_method === 'pickup' ? 'Thank you! Your order is completed as soon as the store confirms your payment.' : `Please tap “Order received” once you have it. If you don’t, it is confirmed automatically on ${fmtDeadline(order.auto_confirm_at)}.`, customerLink(order));
  return { order, message: stage === 'delivered' ? (order.delivery_method === 'pickup' ? 'Marked as picked up.' : 'Marked as delivered.') : 'Shipping status updated.' };
}

export async function respondCancelRequest(id, actor, approve, note) {
  const response = clean(note, 255);
  if (!approve && response.length < 5) throw new OrderError('Please tell the customer why the cancellation was declined.');
  const { order } = await mutate({ _id: id }, async (o, session) => {
    if (o.cancel_request?.status !== 'pending') throw new OrderError('There is no pending cancellation request.', 409);
    if (approve) {
      o.cancel_request.response = response;
      await cancelCore(o, session, actor, 'customer', `Customer request: ${o.cancel_request.reason}`);
    } else {
      Object.assign(o.cancel_request, { status: 'rejected', response, responded_at: now(), responded_by: actor.name });
      log(o, 'cancel_rejected', `Cancellation request declined: ${response}`, actor);
    }
  });
  await notifyCustomer(
    order.user_id,
    'order',
    approve ? `Order ${order.order_number} cancelled` : `Cancellation request declined for ${order.order_number}`,
    approve ? `The seller approved your cancellation request.${refundLine(order)}` : response,
    customerLink(order)
  );
  return { order, message: approve ? 'Request approved – the order was cancelled.' : 'Request declined – the order continues.' };
}

/** COD: an authorised admin confirms the cash was collected (delivered / picked-up orders only). */
export async function collectCod(id, actor, b = {}) {
  const reference = String(b.reference ?? '').trim().toUpperCase();
  if (reference && !/^[A-Z0-9-]{4,40}$/.test(reference)) throw new OrderError('The receipt / remittance number may only contain letters, digits and dashes (4–40).');
  const { order, out: done } = await mutate({ _id: id }, async (o, session) => {
    if (o.payment_method !== 'cod') throw new OrderError('This order is not Cash on Delivery.', 409);
    if (!['delivered', 'completed'].includes(o.status)) throw new OrderError('Confirm the COD collection after the order has been delivered or picked up.', 409);
    await pay.collectCod(o, session, actor, { reference, note: clean(b.note, 200) });
    log(o, 'cod_collected', `${peso(o.total)} Cash on Delivery collection confirmed${reference ? ` · receipt ${reference}` : ''}.`, actor);
    return completePickupIfPaid(o, actor);
  });
  if (done) {
    const [t, m] = pickupDoneNote(order);
    await notifyCustomer(order.user_id, 'order', t, `We received your payment of ${peso(order.total)}. ${m}`, customerLink(order));
    return { order, message: 'Payment collected – the pick-up order is completed and counted in revenue.' };
  }
  await notifyCustomer(order.user_id, 'payment', `Payment received for ${order.order_number}`, `We confirmed your Cash on Delivery payment of ${peso(order.total)}. Thank you!`, customerLink(order));
  return { order, message: 'COD payment confirmed as collected.' };
}

/**
 * Refunds of an order (Refund records): b.refund_id + action review | approve | reject | process | complete | fail,
 * or action 'create' for an admin partial refund { amount, reason, idempotency_key }.
 */
export async function refundAction(id, actor, action, b = {}) {
  const { order, out } = await mutate({ _id: id }, async (o, session) => {
    if (action === 'create') {
      const r = await refunds.createAdjustment(o, session, actor, { amount: b.amount, reason: b.reason, key: b.idempotency_key });
      log(o, 'refund_opened', `Partial refund ${r.refund_number} of ${peso(r.amount)} approved: ${r.reason}`, actor);
      return { refund: r, note: 'created' };
    }
    if (!mongoose.isValidObjectId(b.refund_id)) throw new OrderError('Choose the refund to update.');
    const Refund = mongoose.model('Refund');
    const r = await Refund.findOne({ _id: b.refund_id, order_id: o._id }).session(session);
    if (!r) throw new OrderError('Refund not found for this order.', 404);
    const res = await refunds.act(r, o, session, actor, action, b);
    log(o, `refund_${action}`, `Refund ${r.refund_number}: ${res.note}`, actor);
    return res;
  });
  const r = out.refund;
  const msgs = {
    create: 'Partial refund created and approved. Process it when the money is sent.',
    review: 'Refund marked as under review.',
    approve: 'Refund approved.',
    reject: 'Refund rejected.',
    process: 'Refund marked as processing.',
    complete: 'Refund completed.',
    fail: 'Refund marked as failed. You can retry processing it.',
  };
  if (action === 'complete') await notifyCustomer(order.user_id, 'refund', `Refund processed for ${order.order_number}`, `${peso(r.amount)} was sent to your ${REFUND_METHOD_LABEL(r.method)} · ref ${r.refund_reference}.`, customerLink(order));
  if (action === 'reject') await notifyCustomer(order.user_id, 'refund', `Refund ${r.refund_number} was not approved`, r.rejection_reason, customerLink(order));
  if (['approve', 'create'].includes(action)) await notifyCustomer(order.user_id, 'refund', `Refund approved for ${order.order_number}`, `${peso(r.amount)} will be refunded (${r.refund_number}).`, customerLink(order));
  return { order, refund: r, message: msgs[action] || 'Refund updated.' };
}
const REFUND_METHOD_LABEL = (m) => ({ gcash: 'GCash account', maya: 'Maya account', bank_transfer: 'bank account', cash: 'cash refund', store_credit: 'store credit' })[m] || 'account';

/* ───────── system jobs ───────── */
export async function expireOrder(id) {
  try {
    const { order } = await mutate({ _id: id, status: 'pending', payment_status: { $in: L.CAN_PAY }, payment_deadline: { $lt: now() } }, (o, session) =>
      cancelCore(o, session, SYSTEM, 'system', 'Payment was not received before the deadline')
    );
    await notifyCustomer(order.user_id, 'order', `Order ${order.order_number} cancelled`, 'We did not receive your payment before the deadline, so the order was cancelled and the items were released.', customerLink(order));
    return true;
  } catch (e) {
    if (e.status === 404) return false; // paid / cancelled meanwhile
    throw e;
  }
}

export async function autoComplete(id) {
  try {
    const { order } = await mutate({ _id: id, status: 'delivered' }, async (o) => {
      setStatus(o, 'completed', SYSTEM, `Confirmed automatically ${settings.autoCompleteDays} days after delivery`);
      confirmReceipt(o, 'auto', SYSTEM);
    });
    await notifyCustomer(order.user_id, 'order', `Order ${order.order_number} confirmed`, `We confirmed your order automatically ${settings.autoCompleteDays} days after delivery. You can now rate your items. Return/refund requests are open until ${fmtDeadline(order.return_deadline)}.`, customerLink(order));
    return true;
  } catch (e) {
    if (e.status === 404) return false;
    throw e;
  }
}

/** Job: a pick-up order that is picked up and paid but still open → completed by the store. */
export async function completePaidPickup(id) {
  try {
    const { order, out: done } = await mutate({ _id: id, status: 'delivered', delivery_method: 'pickup' }, (o) => completePickupIfPaid(o, SYSTEM_STORE));
    if (done) {
      const [t, m] = pickupDoneNote(order);
      await notifyCustomer(order.user_id, 'order', t, m, customerLink(order));
    }
    return done;
  } catch (e) {
    if (e.status === 404) return false;
    throw e;
  }
}
const SYSTEM_STORE = { type: 'admin', id: '', name: 'HEXORA TECH' }; // acts as the store (the admin already confirmed pick-up + payment)

/* ───────── serialisation ───────── */
const maskName = (h) => ({ ...h, actor_name: ['admin', 'system'].includes(h.actor_type) ? 'HEXORA TECH' : h.actor_name });
/** Customer-safe payment / refund records (no admin names or internal ids). */
export const paymentView = (p) => ({ id: p._id, method: p.method, provider: p.provider, simulated: p.simulated, amount: p.amount, reference: p.reference, status: p.status, submitted_at: p.submitted_at, paid_at: p.paid_at, failure_reason: p.failure_reason, refunded_amount: p.refunded_amount, history: (p.history || []).map(maskName) });
export const refundView = (r) => ({ id: r._id, refund_number: r.refund_number, source: r.source, amount: r.amount, reason: r.reason, method: r.method, status: r.status, refund_reference: r.refund_reference, original_payment_reference: r.original_payment_reference, requested_at: r.requested_at, approved_at: r.approved_at, processing_at: r.processing_at, completed_at: r.completed_at, rejection_reason: r.rejection_reason, failure_reason: r.status === 'failed' ? 'The transfer could not be completed – we will retry shortly.' : '', history: (r.history || []).map(maskName) });
/** Payments + refunds of the given orders, grouped by order id. */
export async function moneyFor(orderIds) {
  const [ps, rs] = await Promise.all([mongoose.model('Payment').find({ order_id: { $in: orderIds } }).sort({ created_at: 1 }).lean(), mongoose.model('Refund').find({ order_id: { $in: orderIds } }).sort({ created_at: 1 }).lean()]);
  const by = (rows) => rows.reduce((m, r) => m.set(String(r.order_id), [...(m.get(String(r.order_id)) || []), r]), new Map());
  const P = by(ps);
  const R = by(rs);
  return (id) => ({ payments: P.get(String(id)) || [], refunds: R.get(String(id)) || [] });
}
const STRIP = ['inventory_moves', 'inventory_status'];
/** Customer view: hides inventory internals and admin names (shown as the store). */
export function customerView(order, { reviewedIds = [], returns = [], payments = [], refunds: refundRows = [] } = {}) {
  const o = typeof order.toJSON === 'function' ? order.toJSON() : { ...order, id: order._id };
  STRIP.forEach((k) => delete o[k]);
  const mask = (e) => ({ ...e, actor_name: e.actor_type === 'admin' ? 'HEXORA TECH' : e.actor_type === 'system' ? 'HEXORA TECH' : e.actor_name });
  o.status_history = (o.status_history || []).map(mask);
  o.activity = (o.activity || []).filter((a) => !['inventory_released', 'inventory_verified', 'inventory_unverified', 'unpacked'].includes(a.action)).map(mask);
  o.tracking_events = (o.tracking_events || []).map((e) => ({ ...e, actor_name: undefined }));
  const actions = L.customerActions(o, { reviewedIds, windowDays: settings.returnWindowDays });
  const win = L.returnWindow(o, settings.returnWindowDays);
  return {
    ...o,
    reviewed_product_ids: reviewedIds,
    returns,
    payments: payments.map(paymentView),
    refunds: refundRows.map(refundView),
    payment_simulation: settings.paymentSimulation,
    tab: actions.tab,
    actions,
    return_until: win.until || null,
    return_window_days: settings.returnWindowDays,
    auto_confirm_days: settings.autoCompleteDays,
    auto_confirm_at: o.status === 'delivered' ? o.auto_confirm_at || L.autoConfirmAt(o, settings.autoCompleteDays) : null,
    return_deadline: o.status === 'completed' ? o.return_deadline || win.until || null : null,
    payment_accounts: actions.pay || o.payment_status === 'verifying' ? settings.paymentAccounts[o.payment_method] : undefined,
  };
}
