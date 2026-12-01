/**
 * Order lifecycle labels for the UI – mirrors server/services/orderLifecycle.js.
 *   pending → preparing → ready_to_ship → shipped → in_transit → out_for_delivery → delivered → completed | cancelled
 */
export const ORDER_STATUSES = ['pending', 'preparing', 'ready_to_ship', 'shipped', 'in_transit', 'out_for_delivery', 'delivered', 'completed', 'cancelled'];
export const SHIPPING_STATUSES = ['shipped', 'in_transit', 'out_for_delivery'];
export const TRACK_STEPS = ['shipped', 'in_transit', 'out_for_delivery', 'delivered'];

const T = {
  accent: 'bg-accent-soft text-accent-ink',
  primary: 'bg-primary-soft text-primary-ink',
  warning: 'bg-warning/15 text-warning',
  success: 'bg-success-soft text-success',
  danger: 'bg-danger-soft text-danger',
  neutral: 'bg-raised text-muted',
};
export const TONE_CLASS = T;

export const STATUS_META = {
  pending: { label: 'Pending confirmation', tone: T.warning, color: 'var(--hx-warning)', desc: 'Waiting for the seller to confirm your order.' },
  preparing: { label: 'Preparing', tone: T.accent, color: 'var(--hx-accent)', desc: 'The seller accepted your order and is packing it.' },
  ready_to_ship: { label: 'Ready to ship', tone: T.accent, color: '#f59e0b', desc: 'Packed and waiting for the courier.' },
  shipped: { label: 'Shipped', tone: T.primary, color: 'var(--hx-primary)', desc: 'Handed over to the courier.' },
  in_transit: { label: 'In transit', tone: T.primary, color: '#38bdf8', desc: 'On the way to your area.' },
  out_for_delivery: { label: 'Out for delivery', tone: T.primary, color: '#6366f1', desc: 'The rider is delivering it today.' },
  delivered: { label: 'Delivered', tone: T.success, color: '#22c55e', desc: 'Delivered. Tap “Order received” once you have it – it is confirmed automatically after 3 days.' },
  completed: { label: 'Completed', tone: T.success, color: 'var(--hx-success)', desc: 'You confirmed receipt (or it was confirmed automatically). Rate your items – returns/refunds are open for 7 days from receipt.' },
  cancelled: { label: 'Cancelled', tone: T.danger, color: 'var(--hx-danger)', desc: 'This order was cancelled.' },
};
export const stepLabel = (status, method) =>
  method === 'pickup' && status === 'ready_to_ship' ? 'Ready for pick-up' : method === 'pickup' && status === 'delivered' ? 'Picked up' : STATUS_META[status]?.label || status;

export const PAY_LABEL = { cod: 'Cash on Delivery', gcash: 'GCash', maya: 'Maya', bank_transfer: 'Bank Transfer' };
/** Order payment summary – separate from the fulfilment status (server: orderLifecycle.PAYMENT_STATUSES). */
export const PAYMENT_META = {
  unpaid: { label: 'Unpaid', tone: T.warning },
  verifying: { label: 'Pending verification', tone: T.primary },
  cod_pending: { label: 'Pending · pay on delivery', tone: T.neutral },
  paid: { label: 'Paid', tone: T.success },
  failed: { label: 'Payment failed', tone: T.danger },
  partially_refunded: { label: 'Partially refunded', tone: T.accent },
  refunded: { label: 'Refunded', tone: T.success },
  voided: { label: 'Not charged', tone: T.neutral },
};
/** Payment RECORD status (one record per attempt). */
export const PAYMENT_RECORD_META = {
  pending: { label: 'Pending', tone: T.primary },
  paid: { label: 'Paid', tone: T.success },
  failed: { label: 'Failed', tone: T.danger },
  partially_refunded: { label: 'Partially refunded', tone: T.accent },
  refunded: { label: 'Refunded', tone: T.success },
  voided: { label: 'Voided', tone: T.neutral },
};
/** No payment gateway is integrated: manual = verified by the store against its account; simulated = demo only. */
export const PROVIDER_META = {
  manual: { label: 'Manual verification', hint: 'Verified by HEXORA TECH against the store account' },
  simulated: { label: 'SIMULATED', hint: 'Demo payment simulator – not a real transaction' },
  cod: { label: 'Cash on Delivery', hint: 'Collected on delivery / at pick-up, confirmed by the store' },
};
export const paymentLabel = (o) => (o?.payment_status === 'cod_pending' && o?.delivery_method === 'pickup' ? 'Pending · pay at store' : PAYMENT_META[o?.payment_status]?.label || o?.payment_status);

/** Refund records (server: models/Refund.js). */
export const REFUND_STATUSES = ['requested', 'under_review', 'approved', 'rejected', 'processing', 'completed', 'failed'];
export const REFUND_META = {
  requested: { label: 'Refund requested', tone: T.warning },
  under_review: { label: 'Refund under review', tone: T.primary },
  approved: { label: 'Refund approved', tone: T.accent },
  rejected: { label: 'Refund rejected', tone: T.danger },
  processing: { label: 'Refund processing', tone: T.warning },
  completed: { label: 'Refunded', tone: T.success },
  failed: { label: 'Refund failed', tone: T.danger },
};
/** Happy-path progress shown to the customer. */
export const REFUND_STEPS = ['requested', 'approved', 'processing', 'completed'];
export const REFUND_METHODS = { gcash: 'GCash', maya: 'Maya', bank_transfer: 'Bank transfer', cash: 'Cash', store_credit: 'Store credit' };
export const OPEN_REFUND = ['requested', 'under_review', 'approved', 'processing', 'failed'];

export const RETURN_STATUSES = ['submitted', 'under_review', 'approved', 'rejected', 'awaiting_shipment', 'in_transit', 'returned', 'refund_processing', 'refunded', 'completed'];
export const RETURN_META = {
  submitted: { label: 'Request submitted', tone: T.warning },
  under_review: { label: 'Under review', tone: T.primary },
  approved: { label: 'Approved', tone: T.success },
  rejected: { label: 'Rejected', tone: T.danger },
  awaiting_shipment: { label: 'Awaiting return shipment', tone: T.accent },
  in_transit: { label: 'Return in transit', tone: T.primary },
  returned: { label: 'Returned to seller', tone: T.primary },
  refund_processing: { label: 'Refund processing', tone: T.warning },
  refunded: { label: 'Refunded', tone: T.success },
  completed: { label: 'Completed', tone: T.success },
};
export const OPEN_RETURN = RETURN_STATUSES.filter((s) => !['rejected', 'completed'].includes(s));
/** Customer-facing return progress (rejected shows as a terminal state). */
export const RETURN_STEPS = ['submitted', 'under_review', 'approved', 'awaiting_shipment', 'in_transit', 'returned', 'refund_processing', 'refunded', 'completed'];

export const PURCHASE_TABS = [
  ['all', 'All'],
  ['to_pay', 'To Pay'],
  ['to_ship', 'To Ship'],
  ['to_receive', 'To Receive'],
  ['to_review', 'To Review'],
  ['cancelled', 'Cancelled'],
  ['returns', 'Returns'],
];
export const TAB_LABEL = { to_pay: 'To Pay', to_ship: 'To Ship', to_receive: 'To Receive', to_review: 'To Review', completed: 'Completed', cancelled: 'Cancelled' };

export const CANCEL_REASONS = ['Need to change the delivery address', 'Need to change items or quantity', 'Found a better price elsewhere', 'Payment problems', 'Ordered by mistake', 'Changed my mind'];
export const SELLER_CANCEL_REASONS = ['Item out of stock', 'Item failed quality check', 'Unable to reach the customer', 'Delivery address is outside our service area', 'Suspected fraudulent order'];
export const COURIERS = ['J&T Express', 'LBC Express', 'Ninja Van', 'Flash Express', 'GoGo Xpress', 'Lalamove', 'Grab Express', '2GO Express', 'HEXORA rider'];

export const isOpenOrder = (s) => !['completed', 'cancelled'].includes(String(s).toLowerCase());
export const fmtDate = (d, time = true) => (d ? new Date(d).toLocaleString('en-PH', { month: 'short', day: 'numeric', year: 'numeric', ...(time ? { hour: 'numeric', minute: '2-digit' } : {}) }) : '—');
/** "5h 12m left" for payment deadlines. */
export function timeLeft(d, now = Date.now()) {
  const ms = new Date(d).getTime() - now;
  if (!(ms > 0)) return 'expired';
  const h = Math.floor(ms / 3600e3);
  const m = Math.floor((ms % 3600e3) / 60e3);
  return h >= 24 ? `${Math.floor(h / 24)}d ${h % 24}h left` : h ? `${h}h ${m}m left` : `${m}m left`;
}
