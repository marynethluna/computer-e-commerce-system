/**
 * Marketplace order lifecycle – PURE rules (no DB), unit-tested in test/orderLifecycle.test.js.
 *
 *   Fulfilment:  pending (Pending confirmation) → preparing → ready_to_ship → shipped → in_transit
 *                → out_for_delivery → delivered → completed            (any pre-shipment state → cancelled)
 *   Store pick-up skips the courier legs: ready_to_ship ("Ready for pick-up") → delivered ("Picked up").
 *   Payment is tracked separately (payment_status), see PAYMENT_STATUSES.
 */

export const ORDER_STATUSES = ['pending', 'preparing', 'ready_to_ship', 'shipped', 'in_transit', 'out_for_delivery', 'delivered', 'completed', 'cancelled'];
export const SHIPPING_STATUSES = ['shipped', 'in_transit', 'out_for_delivery'];
export const TRACK_STEPS = ['shipped', 'in_transit', 'out_for_delivery', 'delivered'];
export const PRE_SHIPMENT = ['pending', 'preparing', 'ready_to_ship'];

/**
 * Order payment summary (the Payment collection holds the full record of every attempt):
 * unpaid             – online payment (GCash / Maya / bank) not yet submitted; expires at payment_deadline
 * verifying          – PENDING: payment submitted, waiting for the store to verify it (or the simulator)
 * cod_pending        – PENDING: Cash on Delivery / pay at store, collected on delivery
 * paid               – verified online payment, or COD collection confirmed by the store
 * failed             – submitted payment could not be verified; the customer can pay again before the deadline
 * partially_refunded – part of the paid amount was refunded (completed Refund records)
 * refunded           – the full paid amount was refunded
 * voided             – unpaid / COD order cancelled, nothing was paid
 * A cancelled paid order stays `paid` until its Refund record is completed – cancelling never means refunded.
 */
export const PAYMENT_STATUSES = ['unpaid', 'verifying', 'paid', 'cod_pending', 'failed', 'partially_refunded', 'refunded', 'voided'];
export const PAYMENT_LABELS = { unpaid: 'Unpaid', verifying: 'Pending verification', cod_pending: 'Pending (COD)', paid: 'Paid', failed: 'Failed', partially_refunded: 'Partially refunded', refunded: 'Refunded', voided: 'Voided' };
/** Payment can still be made (To Pay). */
export const CAN_PAY = ['unpaid', 'failed'];
export const ONLINE_METHODS = ['gcash', 'maya', 'bank_transfer'];

const NEXT = {
  pending: ['preparing', 'cancelled'],
  preparing: ['ready_to_ship', 'cancelled'],
  ready_to_ship: ['shipped', 'delivered', 'cancelled'],
  shipped: ['in_transit', 'out_for_delivery', 'delivered'],
  in_transit: ['out_for_delivery', 'delivered'],
  out_for_delivery: ['in_transit', 'delivered'], // in_transit again = failed attempt / re-routed
  delivered: ['completed'],
  completed: [],
  cancelled: [],
};

export const LABELS = {
  pending: 'Pending confirmation',
  preparing: 'Preparing',
  ready_to_ship: 'Ready to ship',
  shipped: 'Shipped',
  in_transit: 'In transit',
  out_for_delivery: 'Out for delivery',
  delivered: 'Delivered',
  completed: 'Completed',
  cancelled: 'Cancelled',
};
export const label = (status, method = 'delivery') =>
  method === 'pickup' && status === 'ready_to_ship' ? 'Ready for pick-up' : method === 'pickup' && status === 'delivered' ? 'Picked up' : LABELS[status] || status;

const isPickup = (o) => o?.delivery_method === 'pickup';
export const isOnline = (o) => ONLINE_METHODS.includes(o?.payment_method);
/** Fulfilment may start: COD (collected later) or a verified online payment. */
export const paymentCleared = (o) => o?.payment_method === 'cod' || o?.payment_status === 'paid';
/** Unpaid online orders stay in "To Pay" (and cannot be confirmed by the seller). */
export const awaitingPayment = (o) => o?.status === 'pending' && ['unpaid', 'verifying', 'failed'].includes(o?.payment_status);
/** Money was (possibly) received → cancelling must open a refund record. */
export const needsRefund = (o) => ['paid', 'verifying', 'partially_refunded'].includes(o?.payment_status);

const fail = (message) => ({ ok: false, message });
const OK = { ok: true };

/**
 * Can `actor` ('customer' | 'admin' | 'system') move `order` to `to`?
 * Returns { ok } or { ok: false, message } – the message is shown to the user as-is.
 */
export function checkTransition(order, to, actor = 'admin') {
  const from = order?.status;
  if (!ORDER_STATUSES.includes(to)) return fail('Unknown order status.');
  if (from === to) return fail(`This order is already ${label(to, order.delivery_method).toLowerCase()}.`);
  if (!(NEXT[from] || []).includes(to)) return fail(`An order that is ${label(from, order.delivery_method).toLowerCase()} cannot be moved to ${label(to, order.delivery_method).toLowerCase()}.`);

  switch (to) {
    case 'preparing':
      if (actor !== 'admin') return fail('Only the store can confirm orders.');
      if (!paymentCleared(order)) return fail(order.payment_status === 'verifying' ? 'Verify the customer’s payment before confirming this order.' : 'This order has not been paid yet.');
      return OK;
    case 'ready_to_ship':
      if (actor !== 'admin') return fail('Only the store can update fulfilment.');
      if (!order.preparation?.inventory_verified_at || !order.preparation?.packed_at) return fail('Verify the inventory and mark the items as packed first.');
      return OK;
    case 'shipped':
      if (actor !== 'admin') return fail('Only the store can hand orders over to the courier.');
      if (isPickup(order)) return fail('Store pick-up orders are not shipped. Mark them as picked up instead.');
      if (!order.shipment?.courier || !order.shipment?.tracking_number) return fail('Arrange the shipment first: enter the courier and tracking number.');
      return OK;
    case 'in_transit':
    case 'out_for_delivery':
      if (actor !== 'admin') return fail('Only the store can update the shipping status.');
      if (isPickup(order)) return fail('Store pick-up orders have no courier tracking.');
      return OK;
    case 'delivered':
      if (from === 'ready_to_ship' && !isPickup(order)) return fail('Mark the order as shipped before it can be delivered.');
      if (actor === 'system') return fail('Delivery must be confirmed by the courier/store or the customer.');
      return OK;
    case 'completed':
      // the store completes a pick-up order itself once it was handed over at the counter AND paid
      if (actor === 'admin' && !(isPickup(order) && ['paid', 'partially_refunded'].includes(order.payment_status))) {
        return fail(isPickup(order) ? 'Confirm the payment first – a pick-up order is completed once it is picked up and paid.' : 'Delivery orders are completed by the customer (Order received) or automatically after the confirmation period.');
      }
      return OK;
    case 'cancelled':
      if (actor === 'customer' && from !== 'pending') return fail('The store is already preparing this order. Send a cancellation request instead.');
      if (actor === 'system' && !(from === 'pending' && CAN_PAY.includes(order.payment_status))) return fail('Only unpaid orders expire automatically.');
      return OK;
    default:
      return OK;
  }
}

/**
 * Customer cancellation path:
 *   'cancel'  – immediate (still pending: unpaid, or not yet accepted by the seller)
 *   'request' – seller already accepted; the customer can ask, the seller approves/rejects
 *   null      – shipped or finished; use Returns after delivery
 */
export function customerCancelMode(order) {
  if (order?.status === 'pending') return 'cancel';
  if (['preparing', 'ready_to_ship'].includes(order?.status) && order?.cancel_request?.status !== 'pending') return 'request';
  return null;
}

/**
 * "Order received" button – only once the rider is out for delivery (or it was delivered).
 * Pick-up: once it is ready for pick-up / marked picked up. Never while it is still shipped / in transit.
 */
export function canConfirmReceived(order) {
  if (isPickup(order)) return ['ready_to_ship', 'delivered'].includes(order?.status);
  return ['out_for_delivery', 'delivered'].includes(order?.status);
}

/** Rating opens once the order is officially confirmed (customer "Order received" or the automatic confirmation). */
export const REVIEWABLE = ['completed'];

/** When the order was officially confirmed as received (manual or automatic). */
export const receivedAt = (order) => (order?.status === 'completed' ? order.received_at || order.completed_at || null : null);

/** Automatic confirmation moment for a delivered order: delivered_at + confirmDays. */
export function autoConfirmAt(order, confirmDays = 3) {
  if (order?.status !== 'delivered' || !order.delivered_at) return null;
  return new Date(new Date(order.delivered_at).getTime() + confirmDays * 864e5);
}

/**
 * Return/refund requests: only after the order is OFFICIALLY CONFIRMED (not when the admin marks it delivered),
 * for `windowDays` from that confirmation. Requests filed in time keep being processed after the deadline.
 */
export function returnWindow(order, windowDays = 7, now = new Date()) {
  if (order?.status === 'delivered') return { eligible: false, pending_confirmation: true, reason: 'Returns open once you confirm you received the order (tap “Order received”, or it is confirmed automatically).' };
  const from = receivedAt(order);
  if (!from) return { eligible: false, reason: 'Returns can be requested once the order has been received.' };
  const until = new Date(new Date(from).getTime() + windowDays * 864e5);
  if (now > until) return { eligible: false, until, reason: `The ${windowDays}-day return period for this order ended on ${until.toDateString()}.` };
  return { eligible: true, until };
}

/** My Purchases tab for an order: to_pay | to_ship | to_receive | to_review | completed | cancelled */
export function purchaseTab(order, reviewedIds = []) {
  const s = order?.status;
  if (s === 'cancelled') return 'cancelled';
  if (awaitingPayment(order)) return 'to_pay';
  if (s === 'pending' || s === 'preparing' || (s === 'ready_to_ship' && !isPickup(order))) return 'to_ship';
  // delivered but not yet confirmed by the customer (or automatically) → still To Receive
  if (SHIPPING_STATUSES.includes(s) || s === 'ready_to_ship' || s === 'delivered') return 'to_receive';
  if (REVIEWABLE.includes(s)) {
    const ids = new Set((reviewedIds || []).map(Number));
    return (order.items || []).some((it) => !ids.has(Number(it.product_id))) ? 'to_review' : 'completed';
  }
  return 'completed';
}

/** Admin order-management sections → fulfilment statuses. */
export const ADMIN_SECTIONS = {
  new: ['pending'],
  preparing: ['preparing'],
  ready: ['ready_to_ship'],
  shipping: SHIPPING_STATUSES,
  delivered: ['delivered', 'completed'],
  cancelled: ['cancelled'],
};

/** What the customer can do right now (drives the buttons). */
export function customerActions(order, { reviewedIds = [], windowDays = 7, now = new Date() } = {}) {
  const tab = purchaseTab(order, reviewedIds);
  return {
    tab,
    pay: order?.status === 'pending' && CAN_PAY.includes(order?.payment_status) && isOnline(order),
    cancel: customerCancelMode(order),
    track: [...SHIPPING_STATUSES, 'delivered', 'completed'].includes(order?.status) && !isPickup(order),
    receive: canConfirmReceived(order),
    review: tab === 'to_review',
    return: returnWindow(order, windowDays, now).eligible,
  };
}

/** Legacy (pre-lifecycle) status → new status. */
export function migrateStatus(status, method = 'delivery') {
  if (status === 'active') return 'pending';
  if (status === 'ready') return method === 'pickup' ? 'ready_to_ship' : 'out_for_delivery';
  return status;
}
