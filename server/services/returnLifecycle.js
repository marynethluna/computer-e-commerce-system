/**
 * Return / refund request lifecycle – PURE rules, unit-tested in test/orderLifecycle.test.js.
 *
 *   submitted → under_review (incl. "request more info") → approved | rejected
 *   approved → awaiting_shipment (item must come back) → in_transit (customer shipped it) → returned (seller received it)
 *   returned | approved (no return needed) → refund_processing → refunded → completed
 *   Replacement requests: returned | approved → completed (replacement sent)
 *
 * Simplified admin flow (what the admin panel uses): every open request is decided in ONE step –
 *   resolve → completed  (refund/return: refund paid with its reference, optional restock · replacement: sent)
 *   reject  → rejected   (reason shown to the customer)
 * The intermediate statuses above stay valid for requests created before the simplification.
 */
export const RETURN_STATUSES = ['submitted', 'under_review', 'approved', 'rejected', 'awaiting_shipment', 'in_transit', 'returned', 'refund_processing', 'refunded', 'completed'];
export const RETURN_LABELS = {
  submitted: 'Request submitted',
  under_review: 'Under review',
  approved: 'Approved',
  rejected: 'Rejected',
  awaiting_shipment: 'Awaiting return shipment',
  in_transit: 'Return in transit',
  returned: 'Returned to seller',
  refund_processing: 'Refund processing',
  refunded: 'Refunded',
  completed: 'Completed',
};
export const OPEN_RETURN_STATUSES = RETURN_STATUSES.filter((s) => !['rejected', 'completed'].includes(s));
export const LEGACY_RETURN = { pending: 'submitted', denied: 'rejected' };

const wantsMoney = (r) => ['refund', 'return'].includes(r?.request_type);

/** action → { from: [...], to, by } */
export const RETURN_ACTIONS = {
  review: { from: ['submitted'], to: 'under_review', by: 'admin' },
  request_info: { from: ['submitted', 'under_review'], to: 'under_review', by: 'admin' },
  respond: { from: ['under_review'], to: 'under_review', by: 'customer' },
  approve: { from: ['submitted', 'under_review'], to: 'approved', by: 'admin' }, // → awaiting_shipment when the item must be returned
  reject: { from: ['submitted', 'under_review', 'approved', 'awaiting_shipment', 'in_transit', 'returned'], to: 'rejected', by: 'admin' },
  resolve: { from: ['submitted', 'under_review', 'approved', 'awaiting_shipment', 'in_transit', 'returned', 'refund_processing', 'refunded'], to: 'completed', by: 'admin' },
  ship: { from: ['awaiting_shipment'], to: 'in_transit', by: 'customer' },
  receive: { from: ['awaiting_shipment', 'in_transit'], to: 'returned', by: 'admin' },
  refund_start: { from: ['approved', 'returned'], to: 'refund_processing', by: 'admin' },
  refund_complete: { from: ['refund_processing'], to: 'refunded', by: 'admin' },
  complete: { from: ['approved', 'returned', 'refunded'], to: 'completed', by: 'admin' },
};

export function checkReturnAction(request, action, actor = 'admin') {
  const rule = RETURN_ACTIONS[action];
  if (!rule) return { ok: false, message: 'Unknown action.' };
  if (rule.by !== actor) return { ok: false, message: actor === 'customer' ? 'Only the store can do that.' : 'Only the customer can do that.' };
  const s = request?.status;
  if (!rule.from.includes(s)) return { ok: false, message: `Not possible while the request is “${RETURN_LABELS[s] || s}”.` };
  if (action === 'respond' && !(request.info_request?.message && !request.info_request?.responded_at)) return { ok: false, message: 'The store has not asked for more information.' };
  if (action === 'refund_start' && !wantsMoney(request)) return { ok: false, message: 'Replacement requests are completed, not refunded.' };
  if (action === 'refund_start' && s === 'approved' && request.require_return) return { ok: false, message: 'Confirm that the returned item was received first.' };
  if (action === 'complete') {
    if (s === 'refunded') return { ok: true, to: 'completed' };
    if (wantsMoney(request)) return { ok: false, message: 'Process the refund before completing this request.' };
    if (s === 'approved' && request.require_return) return { ok: false, message: 'Wait for the returned item first.' };
  }
  return { ok: true, to: action === 'approve' && request.require_return ? 'awaiting_shipment' : rule.to };
}
