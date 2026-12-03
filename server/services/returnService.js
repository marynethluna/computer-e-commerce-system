/**
 * Return / refund requests (DB layer). Rules: services/returnLifecycle.js.
 * Each action runs in a transaction, appends to the request history (who / when / note) and mirrors the
 * decision into the order's transaction history, then notifies the other side.
 */
import mongoose from 'mongoose';
import ReturnRequest from '../models/ReturnRequest.js';
import Order from '../models/Order.js';
import Refund from '../models/Refund.js';
import { restockReturn } from './inventoryService.js';
import * as refunds from './refundService.js';
import { checkReturnAction, RETURN_LABELS } from './returnLifecycle.js';
import { notifyAdmin, notifyCustomer } from '../helpers/notify.js';
import { saveDataUrl } from '../helpers/uploads.js';
import { OrderError } from './errors.js';

const clean = (v, max = 1000) => String(v ?? '').trim().slice(0, max);
const peso = (n) => `₱${Number(n || 0).toLocaleString('en-PH', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
const PAY = refunds.REFUND_METHODS;
const wantsMoney = (r) => ['refund', 'return'].includes(r?.request_type);

export async function savePhotos(list, max = 4) {
  const arr = [].concat(list || []).filter(Boolean);
  if (arr.length > max) throw new OrderError(`You can attach up to ${max} photos.`);
  const out = [];
  for (const p of arr) out.push(await saveDataUrl(p, 'returns'));
  return out;
}

/**
 * actor: { type: 'admin' | 'customer', name, id }
 * For customers `userId` scopes the lookup to their own requests.
 */
export async function returnAction(id, actor, action, b = {}, { userId } = {}) {
  if (!mongoose.isValidObjectId(id)) throw new OrderError('Request not found.', 404);
  // validate input + upload photos BEFORE the transaction (file writes are not transactional)
  const note = clean(b.note ?? b.message, 1000);
  if (action === 'reject' && note.length < 5) throw new OrderError('Please give the customer a reason for rejecting the request.');
  if (action === 'request_info' && note.length < 5) throw new OrderError('Tell the customer what information or photos you need.');
  if (action === 'respond' && note.length < 5) throw new OrderError('Please describe the additional information (at least 5 characters).');
  const courier = clean(b.courier, 40);
  const tracking = String(b.tracking_number ?? '').trim();
  if (action === 'ship' && (courier.length < 2 || !/^\d{4,12}$/.test(tracking))) throw new OrderError('Enter the courier and the tracking number (numbers only, up to 12 digits).');
  const reference = String(b.reference ?? '').trim().toUpperCase();
  if ((action === 'refund_complete' || (action === 'resolve' && b.reference !== undefined)) && !/^[A-Z0-9-]{4,60}$/.test(reference)) throw new OrderError('Enter the refund transaction reference (4–60 letters or digits).');
  const photos = action === 'respond' ? await savePhotos(b.photos, 4) : [];

  let request;
  let message = '';
  await mongoose.connection.transaction(async (session) => {
    const r = await ReturnRequest.findOne({ _id: id, ...(userId ? { user_id: userId } : {}) }).session(session);
    if (!r) throw new OrderError('Request not found.', 404);
    if (action === 'approve') r.require_return = b.require_return !== false && b.require_return !== 'false';
    const chk = checkReturnAction(r, action, actor.type);
    if (!chk.ok) throw new OrderError(chk.message, 409);
    const at = new Date();
    const order = r.order_id ? await Order.findById(r.order_id).session(session) : await Order.findOne({ order_number: r.order_number, user_id: r.user_id }).session(session);
    const lineTotal = (() => {
      const it = order?.items.find((i) => i.product_id === r.product_id);
      return it ? it.price * Math.min(r.quantity || 1, it.quantity) : 0;
    })();
    let msg = '';
    switch (action) {
      case 'review':
        msg = 'Request is being reviewed.';
        break;
      case 'request_info':
        r.set('info_request', { message: note, requested_at: at, response: '', response_photos: [], responded_at: null });
        r.admin_note = note;
        msg = `More information requested: ${note}`;
        break;
      case 'respond':
        r.info_request.response = note;
        r.info_request.response_photos = photos;
        r.info_request.responded_at = at;
        r.photos = [...r.photos, ...photos].slice(0, 8);
        msg = `Customer replied: ${note}`;
        break;
      case 'approve':
        r.instructions = clean(b.instructions, 1000) || (r.require_return ? 'Pack the item with its box, accessories and receipt. Drop it off at HEXORA TECH (Paragon Village, Brgy. Cabuco, Trece Martires City, Cavite – daily 9 AM–8 PM) or ship it to that address, then enter the courier and tracking number here.' : '');
        r.admin_note = note || 'Your request was approved.';
        msg = r.require_return ? 'Approved – waiting for the item to be returned.' : 'Approved – no need to return the item.';
        break;
      case 'reject':
        r.admin_note = note;
        msg = `Rejected: ${note}`;
        break;
      case 'ship':
        r.set('return_shipment', { courier, tracking_number: tracking, shipped_at: at });
        msg = `Item shipped back · ${courier} ${tracking}`;
        break;
      case 'receive': {
        r.received_at = at;
        if (note) r.admin_note = note;
        // Resellable items go back into stock – once, inside the same transaction (bundles via planMoves)
        const restock = b.restock !== false && b.restock !== 'false';
        if (restock && !r.restocked_qty) {
          await restockReturn(r, r.quantity || 1, session, actor); // ledger row; unique ref → never twice
          r.restocked_qty = r.quantity || 1;
        }
        msg = `Returned item received by the store${restock ? ` and ${r.quantity || 1} unit(s) restocked` : ' (not restocked – damaged/defective)'}.${note ? ` ${note}` : ''}`;
        break;
      }
      case 'refund_start': {
        const amount = b.amount === undefined || b.amount === '' ? lineTotal : Number(b.amount);
        if (!Number.isFinite(amount) || amount <= 0) throw new OrderError('Enter a refund amount greater than zero.');
        if (lineTotal && amount > lineTotal + 0.001) throw new OrderError(`The refund cannot exceed ${peso(lineTotal)} for this item.`);
        if (!order) throw new OrderError('The order for this request no longer exists.', 409);
        const method = PAY[b.method] ? b.method : order.payment_method === 'cod' ? 'cash' : order.payment_method;
        const rec = await refunds.openForReturn(r, order, session, actor, { amount, method, payout_account: b.payout_account });
        r.refund_id = rec._id;
        msg = `Refund ${rec.refund_number} of ${peso(amount)} to ${PAY[method]} is being processed.`;
        break;
      }
      case 'refund_complete': {
        const rec = r.refund_id ? await Refund.findById(r.refund_id).session(session) : null;
        if (!rec) throw new OrderError('This request has no refund record to complete.', 409);
        const done = await refunds.act(rec, order, session, actor, 'complete', { reference }, { fromReturn: true });
        msg = `Refund ${rec.refund_number}: ${done.note}`;
        break;
      }
      case 'resolve': {
        // One-step decision: (optional restock of the returned item) + refund paid now, or replacement sent
        if (note) r.admin_note = note;
        const restock = b.restock === true || b.restock === 'true';
        if (restock && !r.restocked_qty) {
          await restockReturn(r, r.quantity || 1, session, actor);
          r.restocked_qty = r.quantity || 1;
          r.received_at = r.received_at || at;
        }
        if (!r.approved_at) r.approved_at = at;
        if (wantsMoney(r) && r.status !== 'refunded') {
          if (!/^[A-Z0-9-]{4,60}$/.test(reference)) throw new OrderError('Enter the refund transaction reference (4–60 letters or digits).');
          if (!order) throw new OrderError('The order for this request no longer exists.', 409);
          let rec = r.refund_id ? await Refund.findById(r.refund_id).session(session) : null;
          if (!rec) {
            const amount = b.amount === undefined || b.amount === '' ? lineTotal : Number(b.amount);
            if (!Number.isFinite(amount) || amount <= 0) throw new OrderError('Enter a refund amount greater than zero.');
            if (lineTotal && amount > lineTotal + 0.001) throw new OrderError(`The refund cannot exceed ${peso(lineTotal)} for this item.`);
            const method = PAY[b.method] ? b.method : order.payment_method === 'cod' ? 'cash' : order.payment_method;
            rec = await refunds.openForReturn(r, order, session, actor, { amount, method, payout_account: b.payout_account });
            r.refund_id = rec._id;
          }
          if (['requested', 'under_review', 'approved', 'failed'].includes(rec.status)) {
            if (rec.status !== 'approved' && rec.status !== 'failed') await refunds.act(rec, order, session, actor, 'approve', {}, { fromReturn: true });
            await refunds.act(rec, order, session, actor, 'process', {}, { fromReturn: true });
          }
          await refunds.act(rec, order, session, actor, 'complete', { reference }, { fromReturn: true });
          msg = `Approved and refunded ${peso(rec.amount)} to ${PAY[rec.method] || rec.method} (ref. ${reference})${restock ? ` · ${r.quantity || 1} unit(s) restocked` : ''}.`;
        } else {
          msg = `${r.request_type === 'replacement' ? 'Approved – replacement sent' : 'Approved'}${restock ? ` · ${r.quantity || 1} unit(s) restocked` : ''}.${note ? ` ${note}` : ''}`;
        }
        break;
      }
      case 'complete':
        if (note) r.admin_note = note;
        msg = r.request_type === 'replacement' ? 'Replacement sent – request completed.' : 'Request completed.';
        break;
      default:
        break;
    }
    if (action === 'review' && !r.reviewed_at) r.reviewed_at = at;
    if (action === 'approve') r.approved_at = at;
    if (action === 'reject') r.rejected_at = at;
    if (chk.to === 'completed') r.completed_at = at;
    if (action === 'approve') r.history.push({ status: 'approved', action, note: note || 'Approved', at, actor_type: actor.type, actor_name: actor.name });
    r.status = chk.to;
    r.history.push({ status: chk.to, action, note: msg, at, actor_type: actor.type, actor_name: actor.name });
    await r.save({ session });
    if (order) {
      order.activity.push({ action: `return_${action}`, message: `${r.request_number} (${r.product_name}): ${msg}`, at, actor_type: actor.type, actor_name: actor.name });
      await order.save({ session });
    }
    request = r;
    message = msg;
  });

  const link = '/account/orders?tab=returns';
  const adminLink = `/admin/returns?search=${request.request_number}`;
  if (actor.type === 'admin') {
    const refund = action === 'refund_complete';
    await notifyCustomer(request.user_id, refund ? 'refund' : 'return', refund ? `Refund processed for ${request.request_number}` : `Return ${request.request_number}: ${RETURN_LABELS[request.status]}`, message, link);
  } else {
    await notifyAdmin('return', `Return ${request.request_number}: ${action === 'ship' ? 'item shipped back' : 'customer replied'}`, message, { customer_name: request.customer_name, link: adminLink });
  }
  return { request, message };
}
