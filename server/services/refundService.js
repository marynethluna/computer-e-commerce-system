/**
 * Refund records (models/Refund.js) – one workflow for cancellations, returns and admin adjustments.
 * Always called inside the order's transaction (orderService.mutate) so the refund, the payment it refunds
 * and the order summary change together.
 *
 * Safeguards
 *   • duplicate refunds: unique `source_key` (one per cancellation / return / idempotency key) + unique reference
 *   • over-refunding: amount ≤ paid − already refunded − other open refunds; completion applies the amount to
 *     the payment with one atomic conditional update (paymentService.applyRefund)
 *   • the original payment record is never removed – it only gains refunded_amount / a refunded status
 *   • an order counts as refunded only when a refund is COMPLETED (cancelling never implies refunded)
 */
import crypto from 'node:crypto';
import Refund, { OPEN_REFUND } from '../models/Refund.js';
import Payment from '../models/Payment.js';
import ReturnRequest from '../models/ReturnRequest.js';
import * as pay from './paymentService.js';
import { OrderError } from './errors.js';

const now = () => new Date();
const round = (n) => Math.round(Number(n || 0) * 100) / 100;
const peso = (n) => `₱${Number(n || 0).toLocaleString('en-PH', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
const clean = (v, max = 300) => String(v ?? '').trim().replace(/\s+/g, ' ').slice(0, max);
const hist = (status, note, actor) => ({ status, note, at: now(), actor_type: actor?.type || 'system', actor_name: actor?.name || 'System' });
export const REFUND_METHODS = { gcash: 'GCash', maya: 'Maya', bank_transfer: 'Bank transfer', cash: 'Cash', store_credit: 'Store credit' };
export const REFUND_LABELS = { requested: 'Requested', under_review: 'Under review', approved: 'Approved', rejected: 'Rejected', processing: 'Processing', completed: 'Completed', failed: 'Failed' };

/** action → allowed source statuses → target (PURE – unit-tested). */
export const REFUND_ACTIONS = {
  review: { from: ['requested'], to: 'under_review' },
  approve: { from: ['requested', 'under_review'], to: 'approved' },
  reject: { from: ['requested', 'under_review', 'approved'], to: 'rejected' },
  process: { from: ['approved', 'failed'], to: 'processing' },
  complete: { from: ['processing'], to: 'completed' },
  fail: { from: ['processing'], to: 'failed' },
};
export function checkRefundAction(refund, action, b = {}) {
  const rule = REFUND_ACTIONS[action];
  if (!rule) return { ok: false, message: 'Unknown refund action.' };
  const s = refund?.status;
  if (s === 'completed') return { ok: false, message: 'This refund was already completed.' };
  if (!rule.from.includes(s)) return { ok: false, message: `Not possible while the refund is “${REFUND_LABELS[s] || s}”.` };
  if (action === 'reject' && clean(b.reason).length < 5) return { ok: false, message: 'A rejection reason is required (at least 5 characters).' };
  if (action === 'reject' && refund.source === 'return') return { ok: false, message: 'Return refunds follow the return request – reject the return instead.' };
  if (action === 'fail' && clean(b.reason).length < 5) return { ok: false, message: 'Describe why the refund failed (at least 5 characters).' };
  if (action === 'complete' && !/^[A-Z0-9-]{4,60}$/.test(String(b.reference ?? '').trim().toUpperCase())) return { ok: false, message: 'Enter the refund transaction reference (4–60 letters, digits or dashes).' };
  return { ok: true, to: rule.to };
}

/** Paid − refunded − other open refunds (what can still be refunded from this payment). */
export async function refundable(payment, session, exceptId = null) {
  if (!payment) return 0;
  const open = await Refund.find({ payment_id: payment._id, status: { $in: OPEN_REFUND }, ...(exceptId ? { _id: { $ne: exceptId } } : {}) }, { amount: 1 }).session(session).lean();
  return round(payment.amount - (payment.refunded_amount || 0) - open.reduce((n, r) => n + r.amount, 0));
}

const refundNumber = () => `RF-${new Date().toISOString().slice(0, 10).replace(/-/g, '')}-${crypto.randomBytes(3).toString('hex').toUpperCase()}`;

async function create(order, session, actor, f) {
  const amount = round(f.amount);
  if (!(amount > 0)) throw new OrderError('Enter a refund amount greater than zero.');
  if (f.payment && f.payment.status !== 'pending') {
    const max = await refundable(f.payment, session);
    if (amount > max + 0.001) throw new OrderError(max > 0 ? `The refund cannot exceed ${peso(max)} (paid ${peso(f.payment.amount)}, already refunded or being refunded ${peso(f.payment.amount - max)}).` : 'The full payment has already been refunded or is being refunded.', 409);
  }
  const history = [hist('requested', f.requestNote || f.reason, f.requestedBy || actor)];
  if (f.status === 'under_review') history.push(hist('under_review', f.statusNote, actor));
  if (['approved', 'processing'].includes(f.status)) history.push(hist('approved', f.statusNote, actor));
  if (f.status === 'processing') history.push(hist('processing', `Refund to ${REFUND_METHODS[f.method] || f.method} started`, actor));
  try {
    const [r] = await Refund.create(
      [
        {
          refund_number: refundNumber(),
          order_id: order._id,
          order_number: order.order_number,
          user_id: order.user_id,
          customer_name: order.customer_name,
          payment_id: f.payment?._id || null,
          original_payment_reference: f.payment?.reference || order.payment_reference || '',
          return_id: f.return_id || null,
          source: f.source,
          source_key: f.source_key,
          amount,
          reason: clean(f.reason, 500),
          method: f.method || defaultMethod(order),
          payout_account: clean(f.payout_account || order.payment_account, 80),
          status: f.status,
          requested_at: f.requested_at || now(),
          reviewed_at: f.status === 'under_review' ? now() : null,
          approved_at: ['approved', 'processing'].includes(f.status) ? now() : null,
          processing_at: f.status === 'processing' ? now() : null,
          processed_by: actor?.type === 'admin' ? { name: actor.name, id: String(actor.id || '') } : { name: '', id: '' },
          history,
        },
      ],
      { session }
    );
    return r;
  } catch (e) {
    if (e?.code === 11000 && /source_key/.test(e.message)) throw new OrderError('A refund for this request already exists – duplicate refunds are not allowed.', 409);
    throw e;
  }
}
const defaultMethod = (order) => (order.payment_method === 'cod' ? 'cash' : order.payment_method);

/** Cancelled order: open a refund when money was (possibly) received. Returns the refund or null. */
export async function openForCancellation(order, session, actor, reason) {
  const settled = await pay.settledFor(order, session);
  const pending = settled ? null : await pay.pendingFor(order, session);
  const payment = settled || (pending && pending.provider !== 'cod' ? pending : null);
  if (!payment) return null;
  const amount = settled ? await refundable(settled, session) : payment.amount;
  if (!(amount > 0)) return null;
  return create(order, session, actor, {
    source: 'cancellation',
    source_key: `cancel:${order._id}`,
    payment,
    amount,
    reason: `Order cancelled: ${reason}`,
    status: settled ? 'approved' : 'under_review',
    statusNote: settled ? 'Approved automatically – order cancelled before shipment' : 'Waiting for the payment to be verified before the refund can be approved',
  });
}

/** Return request refund (return approved / item received). Creates an approved → processing refund. */
export async function openForReturn(ret, order, session, actor, { amount, method, payout_account }) {
  const payment = await pay.settledFor(order, session);
  if (!payment) throw new OrderError(order.payment_method === 'cod' ? 'Confirm the Cash on Delivery collection for this order before refunding it.' : 'This order has no confirmed payment to refund.', 409);
  const r = await create(order, session, actor, {
    source: 'return',
    source_key: `return:${ret._id}`,
    payment,
    amount,
    method,
    payout_account,
    reason: `${ret.request_number} · ${ret.reason_category || 'Return'}: ${clean(ret.reason, 200)}`,
    requested_at: ret.created_at,
    requestedBy: { type: 'customer', name: ret.customer_name },
    requestNote: `Return ${ret.request_number} submitted`,
    status: 'processing',
    statusNote: `Return ${ret.request_number} approved`,
  });
  return r;
}

/** Admin partial refund (price adjustment / goodwill). `key` makes retries of the same submit idempotent. */
export async function createAdjustment(order, session, actor, { amount, reason, key }) {
  const k = String(key ?? '').trim();
  if (!/^[A-Za-z0-9-]{8,64}$/.test(k)) throw new OrderError('Missing idempotency key – please reload the page and try again.');
  if (clean(reason).length < 5) throw new OrderError('Give a reason for the refund (at least 5 characters).');
  const payment = await pay.settledFor(order, session);
  if (!payment) throw new OrderError('This order has no confirmed payment to refund.', 409);
  return create(order, session, actor, { source: 'adjustment', source_key: `adjust:${order._id}:${k}`, payment, amount, reason, status: 'approved', statusNote: `Partial refund approved by ${actor.name}` });
}

/** Payment decision on a cancelled order: an open cancellation refund follows the outcome. */
export async function onPaymentDecision(order, session, actor, approved) {
  const r = await Refund.findOne({ order_id: order._id, source: 'cancellation', status: { $in: ['requested', 'under_review'] } }).session(session);
  if (!r) return null;
  if (approved) {
    r.status = 'approved';
    r.approved_at = now();
    r.history.push(hist('approved', 'Payment verified – refund approved', actor));
  } else {
    r.status = 'rejected';
    r.rejection_reason = 'The payment could not be verified, so there is nothing to refund.';
    r.history.push(hist('rejected', r.rejection_reason, actor));
  }
  await r.save({ session });
  return r;
}

/**
 * Move a refund through its workflow. Returns { refund, payment }.
 * `fromReturn` – called by returnService (which updates the return itself).
 */
export async function act(refund, order, session, actor, action, b = {}, { fromReturn = false } = {}) {
  const chk = checkRefundAction(refund, action, b);
  if (!chk.ok) throw new OrderError(chk.message, 409);
  const payment = refund.payment_id ? await Payment.findById(refund.payment_id).session(session) : null;
  let note = '';
  switch (action) {
    case 'review':
      refund.reviewed_at = now();
      note = clean(b.note) || 'Refund is being reviewed';
      break;
    case 'approve': {
      if (!payment || !['paid', 'partially_refunded'].includes(payment.status)) throw new OrderError('Verify the payment before approving this refund.', 409);
      const max = await refundable(payment, session, refund._id);
      if (refund.amount > max + 0.001) throw new OrderError(`Only ${peso(max)} can still be refunded for this order.`, 409);
      refund.approved_at = now();
      note = clean(b.note) || 'Refund approved';
      break;
    }
    case 'reject':
      refund.rejection_reason = clean(b.reason);
      note = `Rejected: ${refund.rejection_reason}`;
      break;
    case 'process': {
      if (b.method !== undefined && b.method !== '') {
        if (!REFUND_METHODS[b.method]) throw new OrderError('Choose how the money is refunded.');
        refund.method = b.method;
      }
      if (b.payout_account !== undefined) refund.payout_account = clean(b.payout_account, 80);
      refund.processing_at = now();
      refund.failure_reason = '';
      note = `Refund of ${peso(refund.amount)} to ${REFUND_METHODS[refund.method] || refund.method} started${refund.payout_account ? ` (${refund.payout_account})` : ''}`;
      break;
    }
    case 'complete': {
      if (!payment) throw new OrderError('The original payment record is missing – the refund cannot be applied.', 409);
      refund.refund_reference = String(b.reference).trim().toUpperCase();
      refund.completed_at = now();
      const updated = await pay.applyRefund(payment._id, refund.amount, session, actor, `Refund ${refund.refund_number} completed · ref ${refund.refund_reference}`);
      pay.syncOrder(order, updated);
      note = `Refund of ${peso(refund.amount)} completed · ref ${refund.refund_reference}`;
      break;
    }
    case 'fail':
      refund.failure_reason = clean(b.reason);
      note = `Failed: ${refund.failure_reason}`;
      break;
    default:
      break;
  }
  refund.status = chk.to;
  if (actor?.type === 'admin') refund.processed_by = { name: actor.name, id: String(actor.id || '') };
  refund.history.push(hist(chk.to, note, actor));
  try {
    await refund.save({ session });
  } catch (e) {
    if (e?.code === 11000) throw new OrderError('This refund reference was already used for another refund.', 409);
    throw e;
  }
  // Return refunds driven from the refund screen keep the return request in step
  if (!fromReturn && refund.return_id && ['complete'].includes(action)) {
    const ret = await ReturnRequest.findById(refund.return_id).session(session);
    if (ret && ret.status === 'refund_processing') {
      ret.status = 'refunded';
      ret.history.push({ status: 'refunded', action: 'refund_complete', note, at: now(), actor_type: actor.type, actor_name: actor.name });
      await ret.save({ session });
    }
  }
  return { refund, payment, note };
}

export const listForOrder = (orderId) => Refund.find({ order_id: orderId }).sort({ created_at: 1 }).lean();
