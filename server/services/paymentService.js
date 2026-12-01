/**
 * Payment records (models/Payment.js). Always called inside the order's transaction (orderService.mutate),
 * so the Payment document and the order summary (`order.payment_status`, `paid_at`, `payment_reference`)
 * change together.
 *
 * NO payment gateway is integrated. Providers:
 *   cod        – pending until an admin confirms the cash was collected (delivery or store pick-up)
 *   manual     – customer paid the store account and submitted the receipt reference; an admin verifies it
 *   simulated  – demo simulator (settings.paymentSimulation); labelled SIMULATED, still admin-confirmed
 * A payment becomes `paid` only through confirm() / collectCod(), i.e. an authorised admin action.
 */
import crypto from 'node:crypto';
import Payment from '../models/Payment.js';
import { OrderError } from './errors.js';

const now = () => new Date();
const round = (n) => Math.round(Number(n || 0) * 100) / 100;
const hist = (status, note, actor) => ({ status, note, at: now(), actor_type: actor?.type || 'system', actor_name: actor?.name || 'System' });
const by = (actor) => ({ type: actor?.type || 'system', name: actor?.name || 'System', id: actor?.id ? String(actor.id) : '' });

/** Duplicate-key errors → clear 409 messages (the indexes are the last line of defence against double submits). */
function dup(e) {
  if (e?.code !== 11000) return e;
  if (/one_pending_payment_per_order/.test(e.message)) return new OrderError('A payment for this order is already waiting for verification.', 409);
  return new OrderError('This transaction reference has already been used for another payment.', 409);
}

/** Order summary ← payment record. */
export function syncOrder(order, payment) {
  if (!payment) return;
  const map = { pending: payment.provider === 'cod' ? 'cod_pending' : 'verifying', paid: 'paid', failed: 'failed', partially_refunded: 'partially_refunded', refunded: 'refunded', voided: 'voided' };
  order.payment_status = map[payment.status] || order.payment_status;
  if (payment.paid_at) order.paid_at = payment.paid_at;
  if (payment.reference) order.payment_reference = payment.reference;
}

export const pendingFor = (order, session) => Payment.findOne({ order_id: order._id, status: 'pending' }).session(session);
/** The payment money came from (paid or partly/fully refunded); latest first. */
export const settledFor = (order, session) => Payment.findOne({ order_id: order._id, status: { $in: ['paid', 'partially_refunded', 'refunded'] } }).sort({ paid_at: -1 }).session(session);
export const listFor = (orderId) => Payment.find({ order_id: orderId }).sort({ created_at: 1 }).lean();

/** Checkout: COD orders get their (pending) payment record straight away; online orders when the customer pays. */
export async function openPayment(order, session, actor) {
  if (order.payment_method !== 'cod') return null;
  const [p] = await Payment.create(
    [{ order_id: order._id, order_number: order.order_number, user_id: order.user_id, method: 'cod', provider: 'cod', amount: round(order.total), status: 'pending', history: [hist('pending', order.delivery_method === 'pickup' ? 'Pay at the store on pick-up' : 'Cash on Delivery – collected by the courier on delivery', actor)] }],
    { session }
  );
  return p;
}

/** Customer submitted an online payment (manual reference, or the demo simulator). */
export async function submit(order, session, actor, { reference, simulated = false, account = '' }) {
  try {
    const [p] = await Payment.create(
      [
        {
          order_id: order._id,
          order_number: order.order_number,
          user_id: order.user_id,
          method: order.payment_method,
          provider: simulated ? 'simulated' : 'manual',
          simulated,
          amount: round(order.total),
          reference,
          payer_account: account,
          status: 'pending',
          history: [hist('pending', simulated ? 'SIMULATED payment created by the demo simulator – not a real transaction' : 'Payment reference submitted by the customer – waiting for verification', actor)],
        },
      ],
      { session }
    );
    syncOrder(order, p);
    return p;
  } catch (e) {
    throw dup(e);
  }
}

/** Simulator reference, e.g. SIM-20261128-4F9A2C (never collides with real receipts). */
export const simulatedReference = () => `SIM-${new Date().toISOString().slice(0, 10).replace(/-/g, '')}-${crypto.randomBytes(3).toString('hex').toUpperCase()}`;

/** Admin verification of the pending online payment. */
export async function confirm(order, session, actor, approve, reason = '') {
  const p = await pendingFor(order, session);
  if (!p || p.provider === 'cod') throw new OrderError('There is no submitted payment waiting for verification.', 409);
  if (approve) {
    p.status = 'paid';
    p.paid_at = now();
    p.confirmed_by = by(actor);
    p.history.push(hist('paid', p.simulated ? 'SIMULATED payment confirmed by the store (no money moved)' : `Verified against the store ${p.method} account`, actor));
  } else {
    p.status = 'failed';
    p.failure_reason = reason;
    p.confirmed_by = by(actor);
    p.history.push(hist('failed', reason, actor));
  }
  await p.save({ session });
  syncOrder(order, p);
  return p;
}

/** COD: an authorised admin confirms that the cash was collected (after delivery / at pick-up). */
export async function collectCod(order, session, actor, { reference = '', note = '' } = {}) {
  const p = await pendingFor(order, session);
  if (!p || p.provider !== 'cod') throw new OrderError(order.payment_status === 'paid' ? 'The COD payment was already confirmed.' : 'This order has no Cash on Delivery payment to collect.', 409);
  p.status = 'paid';
  p.paid_at = now();
  p.confirmed_by = by(actor);
  if (reference) p.reference = reference;
  p.history.push(hist('paid', `Cash collected${note ? ` – ${note}` : ''}`, actor));
  try {
    await p.save({ session });
  } catch (e) {
    throw dup(e);
  }
  syncOrder(order, p);
  return p;
}

/** Cancellation of an order whose payment never cleared: pending COD → voided. */
export async function voidPending(order, session, actor, note) {
  const p = await pendingFor(order, session);
  if (!p || p.provider !== 'cod') return null;
  p.status = 'voided';
  p.history.push(hist('voided', note, actor));
  await p.save({ session });
  return p;
}

/**
 * Apply a COMPLETED refund to its payment – one atomic conditional update, so the refunded total can never
 * exceed the paid amount even with concurrent completions.
 */
export async function applyRefund(paymentId, amount, session, actor, note) {
  const amt = round(amount);
  const p = await Payment.findOneAndUpdate(
    { _id: paymentId, status: { $in: ['paid', 'partially_refunded'] }, $expr: { $lte: [{ $add: ['$refunded_amount', amt] }, { $add: ['$amount', 0.001] }] } },
    { $inc: { refunded_amount: amt } },
    { new: true, session }
  );
  if (!p) throw new OrderError('This refund would exceed the amount that was paid.', 409);
  p.refunded_amount = round(p.refunded_amount);
  p.status = p.refunded_amount >= round(p.amount) - 0.001 ? 'refunded' : 'partially_refunded';
  p.history.push(hist(p.status, note, actor));
  await p.save({ session });
  return p;
}
