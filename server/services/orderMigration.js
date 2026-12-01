/**
 * One-time, idempotent upgrade of orders/returns created before the marketplace lifecycle
 * (runs at API start-up; safe to run repeatedly – it only touches documents that still use old values).
 *   orders:  active → pending, ready → out_for_delivery (delivery) / ready_to_ship (pick-up),
 *            payment_status / inventory_status / delivered_at back-filled
 *   returns: pending → submitted, denied → rejected
 *   payments/refunds (inventory & payments upgrade): orders without a Payment record get one built from their
 *            payment fields; the old `order.refund` / `return.refund` sub-documents become Refund records and
 *            are removed; payment_status refund_pending → paid (the open Refund record carries the state)
 */
import crypto from 'node:crypto';
import Order from '../models/Order.js';
import ReturnRequest from '../models/ReturnRequest.js';
import Payment from '../models/Payment.js';
import Refund from '../models/Refund.js';

export async function migrateOrders() {
  const col = Order.collection;
  const r = [];
  // status_history entries first (uses the order's delivery method)
  r.push(await col.updateMany({ 'status_history.status': { $in: ['active', 'ready'] } }, [
    {
      $set: {
        status_history: {
          $map: {
            input: '$status_history',
            as: 'h',
            in: {
              $mergeObjects: [
                '$$h',
                { status: { $switch: { branches: [{ case: { $eq: ['$$h.status', 'active'] }, then: 'pending' }, { case: { $eq: ['$$h.status', 'ready'] }, then: { $cond: [{ $eq: ['$delivery_method', 'pickup'] }, 'ready_to_ship', 'out_for_delivery'] } }], default: '$$h.status' } } },
              ],
            },
          },
        },
      },
    },
  ]));
  r.push(await col.updateMany({ status: 'active' }, { $set: { status: 'pending' } }));
  r.push(await col.updateMany({ status: 'ready', delivery_method: 'pickup' }, { $set: { status: 'ready_to_ship' } }));
  r.push(await col.updateMany({ status: 'ready' }, { $set: { status: 'out_for_delivery' } }));
  // payment: legacy online orders collected the account at checkout and were treated as paid
  r.push(await col.updateMany({ payment_status: { $exists: false }, status: 'cancelled' }, { $set: { payment_status: 'voided' } }));
  r.push(await col.updateMany({ payment_status: { $exists: false }, payment_method: 'cod', status: { $in: ['delivered', 'completed'] } }, { $set: { payment_status: 'paid' } }));
  r.push(await col.updateMany({ payment_status: { $exists: false }, payment_method: 'cod' }, { $set: { payment_status: 'cod_pending' } }));
  r.push(await col.updateMany({ payment_status: { $exists: false } }, [{ $set: { payment_status: 'paid', paid_at: '$created_at' } }]));
  // inventory: legacy checkout deducted stock immediately, legacy cancel restored it
  r.push(await col.updateMany({ inventory_status: { $exists: false }, status: 'cancelled' }, { $set: { inventory_status: 'released' } }));
  r.push(await col.updateMany({ inventory_status: { $exists: false } }, { $set: { inventory_status: 'committed' } }));
  r.push(await col.updateMany({ delivered_at: { $in: [null] }, status: { $in: ['delivered', 'completed'] } }, [{ $set: { delivered_at: { $ifNull: ['$completed_at', '$updated_at'] } } }]));
  r.push(await col.updateMany({ confirmed_at: { $exists: false }, status: { $nin: ['pending', 'cancelled'] } }, [{ $set: { confirmed_at: '$created_at' } }]));

  const rc = ReturnRequest.collection;
  r.push(await rc.updateMany({ status: 'pending' }, { $set: { status: 'submitted' } }));
  r.push(await rc.updateMany({ status: 'denied' }, { $set: { status: 'rejected' } }));
  const money = await migrateMoney();
  const changed = r.reduce((n, x) => n + (x?.modifiedCount || 0), 0) + money;
  if (changed) console.log(`🔁 Upgraded ${changed} legacy order/return record(s) to the marketplace lifecycle.`);
  return changed;
}

const rnd = () => crypto.randomBytes(3).toString('hex').toUpperCase();
const ymd = (d) => new Date(d || Date.now()).toISOString().slice(0, 10).replace(/-/g, '');
const H = (status, note, at) => ({ status, note, at: at || new Date(), actor_type: 'system', actor_name: 'Migration' });

/** Legacy data may reuse a refund reference (unique now) – keep both, suffixing the later one. */
async function createRefund(doc) {
  try {
    return await Refund.create(doc);
  } catch (e) {
    if (e?.code !== 11000 || !/refund_reference/.test(e.message)) throw e;
    return Refund.create({ ...doc, refund_reference: `${doc.refund_reference}-${doc.order_number}`.slice(0, 60), history: [...doc.history, H(doc.status, `Legacy reference ${doc.refund_reference} was shared with another refund – suffixed with the order number`)] });
  }
}

/** Payment + Refund records for orders/returns created before they existed (idempotent). */
export async function migrateMoney() {
  let n = 0;
  const col = Order.collection;
  const withPayment = new Set((await Payment.distinct('order_id')).map(String));
  const orders = await col.find({ payment_status: { $nin: ['unpaid'] } }).toArray();
  for (const o of orders.filter((x) => !withPayment.has(String(x._id)))) {
    const cod = o.payment_method === 'cod';
    const st = o.payment_status;
    let status = null;
    if (cod) status = st === 'cod_pending' ? 'pending' : st === 'voided' ? 'voided' : ['paid', 'refund_pending', 'refunded', 'partially_refunded'].includes(st) ? 'paid' : null;
    else status = st === 'verifying' ? 'pending' : ['paid', 'refund_pending', 'refunded', 'partially_refunded'].includes(st) ? 'paid' : st === 'failed' ? 'failed' : null;
    if (!status) continue;
    const doc = {
      order_id: o._id,
      order_number: o.order_number,
      user_id: o.user_id,
      method: o.payment_method,
      provider: cod ? 'cod' : 'manual',
      simulated: false,
      amount: o.total,
      currency: 'PHP',
      reference: cod ? '' : String(o.payment_reference || ''),
      payer_account: o.payment_account || '',
      status,
      submitted_at: o.payment_submitted_at || o.created_at,
      paid_at: status === 'paid' ? o.paid_at || o.delivered_at || o.created_at : null,
      confirmed_by: { type: 'system', name: 'Migration', id: '' },
      failure_reason: '',
      refunded_amount: 0,
      history: [H(status, 'Created from the order’s payment details (upgrade)', o.paid_at || o.created_at)],
      created_at: o.created_at,
      updated_at: new Date(),
    };
    try {
      await Payment.collection.insertOne(doc);
    } catch (e) {
      if (e?.code !== 11000) throw e;
      await Payment.collection.insertOne({ ...doc, _id: undefined, reference: `${doc.reference}-${o.order_number}`.slice(0, 60) });
    }
    n += 1;
  }

  // order.refund → Refund (cancellations)
  for (const o of await col.find({ 'refund.status': { $in: ['pending', 'processing', 'refunded'] } }).toArray()) {
    const key = `cancel:${o._id}`;
    if (!(await Refund.exists({ source_key: key }))) {
      const pay = await Payment.findOne({ order_id: o._id, status: { $in: ['paid', 'partially_refunded', 'refunded', 'pending'] } });
      const status = { pending: 'approved', processing: 'processing', refunded: 'completed' }[o.refund.status];
      const at = o.refund.requested_at || o.cancelled_at || o.updated_at;
      await createRefund({
        refund_number: `RF-${ymd(at)}-${rnd()}`,
        order_id: o._id,
        order_number: o.order_number,
        user_id: o.user_id,
        customer_name: o.customer_name,
        payment_id: pay?._id || null,
        original_payment_reference: pay?.reference || o.payment_reference || '',
        source: 'cancellation',
        source_key: key,
        amount: o.refund.amount || o.total,
        reason: o.refund.reason || o.cancellation_reason || 'Order cancelled',
        method: o.refund.method === 'cod' ? 'cash' : o.refund.method || o.payment_method,
        refund_reference: status === 'completed' ? o.refund.reference || `LEGACY-${o.order_number}` : '',
        status,
        requested_at: at,
        approved_at: at,
        processing_at: o.refund.processing_at || null,
        completed_at: o.refund.refunded_at || null,
        processed_by: { name: o.refund.processed_by || '', id: '' },
        history: [H('requested', 'Opened when the order was cancelled', at), H('approved', 'Migrated from the order record', at), ...(status !== 'approved' ? [H(status, 'Migrated from the order record', o.refund.refunded_at || o.refund.processing_at || at)] : [])],
      });
      if (status === 'completed' && pay) {
        pay.refunded_amount = Math.min(pay.amount, (pay.refunded_amount || 0) + (o.refund.amount || o.total));
        pay.status = pay.refunded_amount >= pay.amount - 0.001 ? 'refunded' : 'partially_refunded';
        await pay.save();
      }
      n += 1;
    }
  }
  n += (await col.updateMany({ payment_status: 'refund_pending' }, { $set: { payment_status: 'paid' } })).modifiedCount;
  n += (await col.updateMany({ refund: { $exists: true } }, { $unset: { refund: '' } })).modifiedCount;

  // return.refund → Refund (returns)
  const rc = ReturnRequest.collection;
  for (const r of await rc.find({ 'refund.amount': { $gt: 0 }, refund_id: { $in: [null] } }).toArray()) {
    const key = `return:${r._id}`;
    let rec = await Refund.findOne({ source_key: key });
    if (!rec) {
      const o = r.order_id ? await col.findOne({ _id: r.order_id }) : await col.findOne({ order_number: r.order_number, user_id: r.user_id });
      if (!o) continue;
      const pay = await Payment.findOne({ order_id: o._id, status: { $in: ['paid', 'partially_refunded', 'refunded'] } });
      const done = Boolean(r.refund.refunded_at);
      const at = r.refund.processing_at || r.updated_at;
      rec = await createRefund({
        refund_number: `RF-${ymd(at)}-${rnd()}`,
        order_id: o._id,
        order_number: o.order_number,
        user_id: o.user_id,
        customer_name: r.customer_name,
        payment_id: pay?._id || null,
        original_payment_reference: pay?.reference || '',
        return_id: r._id,
        source: 'return',
        source_key: key,
        amount: r.refund.amount,
        reason: `${r.request_number}: ${r.reason || ''}`.slice(0, 500),
        method: r.refund.method === 'cod' ? 'cash' : r.refund.method || 'gcash',
        refund_reference: done ? r.refund.reference || `LEGACY-${r.request_number}` : '',
        status: done ? 'completed' : 'processing',
        requested_at: r.created_at,
        approved_at: at,
        processing_at: at,
        completed_at: r.refund.refunded_at || null,
        history: [H('requested', `Return ${r.request_number} submitted`, r.created_at), H('approved', 'Migrated from the return request', at), H(done ? 'completed' : 'processing', 'Migrated from the return request', r.refund.refunded_at || at)],
      });
      if (done && pay) {
        pay.refunded_amount = Math.min(pay.amount, (pay.refunded_amount || 0) + r.refund.amount);
        pay.status = pay.refunded_amount >= pay.amount - 0.001 ? 'refunded' : 'partially_refunded';
        await pay.save();
        await col.updateOne({ _id: o._id }, { $set: { payment_status: pay.status } });
      }
    }
    await rc.updateOne({ _id: r._id }, { $set: { refund_id: rec._id }, $unset: { refund: '' } });
    n += 1;
  }
  return n;
}
