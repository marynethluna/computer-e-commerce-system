/** Order status labels + tracking steps (active → preparing → ready → delivered → completed). */
export const ORDER_STEPS = ['active', 'preparing', 'ready', 'delivered', 'completed'];
export const STATUS_META = {
  active: { label: 'Order placed', tone: 'bg-primary-soft text-primary-ink', desc: 'We received your order and will confirm it shortly.' },
  preparing: { label: 'Preparing', tone: 'bg-warning/15 text-warning', desc: 'Our team is checking and packing your items.' },
  ready: { label: 'Ready', tone: 'bg-primary-soft text-primary-ink', desc: 'Packed and ready for dispatch or pick-up.' },
  delivered: { label: 'Delivered', tone: 'bg-success-soft text-success', desc: 'Delivered or picked up. Confirm once you have it.' },
  completed: { label: 'Completed', tone: 'bg-success-soft text-success', desc: 'Order received. Thank you for shopping with us!' },
  cancelled: { label: 'Cancelled', tone: 'bg-danger-soft text-danger', desc: 'This order was cancelled.' },
};
export const stepLabel = (status, method) =>
  status === 'ready' ? (method === 'pickup' ? 'Ready for pick-up' : 'Out for delivery') : status === 'delivered' ? (method === 'pickup' ? 'Picked up' : 'Delivered') : STATUS_META[status]?.label || status;
export const PAY_LABEL = { cod: 'Cash on Delivery', gcash: 'GCash', maya: 'Maya', bank_transfer: 'Bank Transfer' };
export const isOpenOrder = (s) => !['completed', 'cancelled'].includes(String(s).toLowerCase());
