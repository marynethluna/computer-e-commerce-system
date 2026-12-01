/**
 * Restocking – monitor, manage and track inventory replenishments (Admin → Restocking).
 *
 *   GET  /api/admin/restocks/monitor?level=attention|out|low|all&search=&category=
 *        stock level per product, units held by unconfirmed orders, units incoming on open restock
 *        orders, units sold in the last 30 days (from the stock ledger), days of stock left and a suggested
 *        re-order quantity.
 *   POST /api/admin/restocks/quick                    { product_id, qty, note?, key? } – adds the units right away
 *   GET  /api/admin/restocks?status=&search=          restock history + summary
 *   POST /api/admin/restocks/:id/receive              { lines: [{ product_id, qty }], note? } – older open orders only
 *   POST /api/admin/restocks/:id/cancel               { reason }                          – older open orders only
 */
import crypto from 'node:crypto';
import mongoose from 'mongoose';
import Product from '../../models/Product.js';
import Restock, { OPEN_RESTOCK } from '../../models/Restock.js';
import StockMovement from '../../models/StockMovement.js';
import { asyncHandler } from '../../helpers/asyncHandler.js';
import { reservedMap, receiveRestock, StockError } from '../../services/inventoryService.js';
import { processStockAlerts, waitingCounts } from '../../services/stockAlertService.js';
import { adminActor } from '../../services/orderService.js';
import { settings } from '../../config/settings.js';

const fail = (res, message, status = 422) => res.status(status).json({ success: false, message });
const rx = (s) => new RegExp(String(s).replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'i');
const str = (v, max) => String(v ?? '').trim().slice(0, max);
const int = (v) => Math.trunc(Number(v));
const DAY = 864e5;
const SALES_DAYS = 30;
const COVER_DAYS = 30; // suggested order covers ~30 days of sales + the low-stock buffer

const restockNumber = () => {
  const d = new Date(Date.now() + 8 * 3600e3); // Manila date
  return `RS-${d.toISOString().slice(0, 10).replace(/-/g, '')}-${crypto.randomInt(1000, 10000)}`;
};

/** Units still expected on open restock orders, per product → { qty, orders: [numbers] } */
async function incomingMap(productIds = null) {
  const rows = await Restock.aggregate([
    { $match: { status: { $in: OPEN_RESTOCK }, ...(productIds ? { 'items.product_id': { $in: productIds } } : {}) } },
    { $unwind: '$items' },
    { $project: { n: '$restock_number', p: '$items.product_id', left: { $subtract: ['$items.qty_ordered', '$items.qty_received'] } } },
    { $match: { left: { $gt: 0 } } },
    { $group: { _id: '$p', qty: { $sum: '$left' }, orders: { $addToSet: '$n' } } },
  ]);
  return new Map(rows.map((r) => [r._id, { qty: r.qty, orders: r.orders }]));
}

/** Net units sold in the last 30 days per product (reserve + deduct − release), from the stock ledger */
async function salesMap() {
  const since = new Date(Date.now() - SALES_DAYS * DAY);
  const rows = await StockMovement.aggregate([
    { $match: { at: { $gte: since }, type: { $in: ['reserve', 'deduct', 'release'] } } },
    { $group: { _id: '$product_id', net: { $sum: '$quantity' } } },
  ]);
  return new Map(rows.map((r) => [r._id, Math.max(0, -r.net)]));
}

export function restockAdvice({ stock, incoming = 0, sold30 = 0 }, low = settings.lowStock) {
  const perDay = sold30 / SALES_DAYS;
  const level = stock <= 0 ? 'out' : stock <= low ? 'low' : 'ok';
  let suggested = Math.max(0, Math.ceil(perDay * COVER_DAYS) + low * 2 - stock - incoming);
  if (level !== 'ok' && suggested === 0 && stock + incoming <= low) suggested = low * 2 - stock - incoming;
  return {
    level,
    per_day: Math.round(perDay * 100) / 100,
    days_left: perDay > 0 ? Math.floor(stock / perDay) : null,
    suggested: Math.max(0, suggested),
    covered: level !== 'ok' && stock + incoming > low, // enough is already on the way
  };
}

/** GET /api/admin/restocks/monitor */
export const monitor = asyncHandler(async (req, res) => {
  const low = settings.lowStock;
  const q = { is_active: true, discontinued_at: null, $or: [{ stock_product_id: null }, { $expr: { $eq: ['$stock_product_id', '$_id'] } }] };
  if (req.query.category) q.category = String(req.query.category);
  if (req.query.search) q.name = rx(req.query.search);
  if (req.query.product_id) { q._id = Number(req.query.product_id) || -1; delete q.is_active; } // Restock box on the Products page (inactive products can be restocked too)
  const products = await Product.find(q, { name: 1, image: 1, category: 1, stock: 1, price: 1 }).sort({ name: 1 }).lean();
  const ids = products.map((p) => p._id);
  const [held, incoming, sold, waiting] = await Promise.all([reservedMap(ids), incomingMap(ids), salesMap(), waitingCounts(ids).catch(() => new Map())]);

  const rows = [];
  for (const p of products) {
    const img = !p.image ? '' : String(p.image).startsWith('/uploads/') ? p.image : `/images/products/${p.image}`;
    const base = { product_id: p._id, name: p.name, image: img, category: p.category, waiting_alerts: waiting.get?.(p._id) || 0 };
    const stock = p.stock || 0;
    const inc = incoming.get(p._id) || { qty: 0, orders: [] };
    const sold30 = sold.get(p._id) || 0;
    rows.push({ ...base, stock, held: held.get(p._id) || 0, incoming: inc.qty, incoming_orders: inc.orders, sold30, ...restockAdvice({ stock, incoming: inc.qty, sold30 }, low) });
  }
  const counts = { out: rows.filter((r) => r.level === 'out').length, low: rows.filter((r) => r.level === 'low').length, ok: rows.filter((r) => r.level === 'ok').length };
  const level = ['out', 'low', 'all'].includes(req.query.level) ? req.query.level : 'attention';
  const shown = rows.filter((r) => (level === 'all' ? true : level === 'attention' ? r.level !== 'ok' : r.level === level));
  const rank = { out: 0, low: 1, ok: 2 };
  shown.sort((a, b) => rank[a.level] - rank[b.level] || Number(a.covered) - Number(b.covered) || (a.days_left ?? 1e9) - (b.days_left ?? 1e9) || a.stock - b.stock);
  res.json({ low_stock_threshold: low, sales_days: SALES_DAYS, counts, rows: shown });
});

function view(r) {
  const o = r.toJSON ? r.toJSON() : r;
  const now = Date.now();
  const ordered = o.items.reduce((s, l) => s + l.qty_ordered, 0);
  const received = o.items.reduce((s, l) => s + l.qty_received, 0);
  return { ...o, id: o.id || o._id, units_ordered: ordered, units_received: received, units_left: o.status === 'cancelled' ? 0 : ordered - received, overdue: OPEN_RESTOCK.includes(o.status) && o.expected_at && new Date(o.expected_at).getTime() + DAY <= now };
}

/** GET /api/admin/restocks */
export const listRestocks = asyncHandler(async (req, res) => {
  const q = {};
  const st = String(req.query.status || '');
  if (st === 'open') q.status = { $in: OPEN_RESTOCK };
  else if (['ordered', 'partial', 'received', 'cancelled'].includes(st)) q.status = st;
  if (req.query.search) {
    const r = rx(req.query.search);
    q.$or = [{ restock_number: r }, { 'items.product_name': r }, { notes: r }];
  }
  const [rows, counts, open] = await Promise.all([
    Restock.find(q).sort({ created_at: -1 }).limit(200),
    Restock.aggregate([{ $group: { _id: '$status', n: { $sum: 1 } } }]),
    Restock.find({ status: { $in: OPEN_RESTOCK } }).lean(),
  ]);
  const c = Object.fromEntries(counts.map((x) => [x._id, x.n]));
  const openViews = open.map(view);
  const monthStart = new Date(Date.now() - 30 * DAY);
  const recvAgg = await StockMovement.aggregate([{ $match: { type: 'restock', at: { $gte: monthStart } } }, { $group: { _id: null, units: { $sum: '$quantity' } } }]);
  res.json({
    counts: { open: (c.ordered || 0) + (c.partial || 0), ...c },
    summary: {
      open_orders: openViews.length,
      incoming_units: openViews.reduce((s, r) => s + r.units_left, 0),
      overdue: openViews.filter((r) => r.overdue).length,
      received_30d: recvAgg[0]?.units || 0,
      open_value: openViews.reduce((s, r) => s + r.items.reduce((t, l) => t + (l.qty_ordered - l.qty_received) * (l.unit_cost || 0), 0), 0),
    },
    restocks: rows.map(view),
  });
});

/**
 * POST /api/admin/restocks/quick { product_id, qty, note?, key? }
 * One click from "Needs restock": the units are added to stock right away (atomic $inc + "restock" ledger row,
 * same transaction) and a received restock record is kept for the history. `key` makes a double click harmless.
 */
export const quickRestock = asyncHandler(async (req, res) => {
  const b = req.body || {};
  const p = await Product.findById(int(b.product_id), { name: 1, stock: 1, stock_product_id: 1, discontinued_at: 1 }).lean();
  if (!p) return fail(res, 'Product not found.', 404);
  if (p.discontinued_at) return fail(res, `${p.name} is discontinued – it can't be restocked.`);
  if (p.stock_product_id && p.stock_product_id !== p._id) return fail(res, `${p.name} uses the stock of product #${p.stock_product_id} – restock that product instead.`);
  const qty = int(b.qty);
  if (!Number.isInteger(qty) || qty < 1 || qty > 10000) return fail(res, 'Enter a quantity from 1 to 10,000.');
  const note = str(b.note, 200);
  const key = /^[A-Za-z0-9-]{8,64}$/.test(String(b.key || '')) ? String(b.key) : undefined;
  if (key) {
    const dup = await Restock.findOne({ client_key: key });
    if (dup) return res.json({ success: true, duplicate: true, message: 'Already restocked.', restock: view(dup), stock: (await Product.findById(p._id, { stock: 1 }).lean())?.stock });
  }
  const actor = await adminActor(req);
  let r;
  let balance;
  const attempt = () => mongoose.connection.transaction(async (session) => {
      const now = new Date();
      r = new Restock({
        restock_number: restockNumber(), client_key: key, notes: note, status: 'received', receipts: 1, created_by: actor.name, ordered_at: now, last_received_at: now, received_at: now,
        items: [{ product_id: p._id, product_name: p.name, qty_ordered: qty, qty_received: qty }],
      });
      const booked = await receiveRestock(r, [{ product_id: p._id, product_name: p.name, qty }], 1, session, actor, note ? `Restock ${r.restock_number} · ${note}` : '');
      balance = booked[0]?.balance_after;
      r.history.push({ action: 'received', by: actor.name, note: note || 'Restocked', lines: booked });
      await r.save({ session });
    });
  for (let i = 0; ; i += 1) {
    try {
      await attempt();
      break;
    } catch (e) {
      if (e?.code === 11000 && key && (await Restock.exists({ client_key: key }))) return res.json({ success: true, duplicate: true, message: 'Already restocked.' });
      if (e?.code === 11000 && i < 4) continue; // RS number collision – try another number
      if (e instanceof StockError) return fail(res, e.message, 409);
      throw e;
    }
  }
  const sent = await processStockAlerts({ productIds: [p._id] }).catch(() => ({ notified: 0 }));
  const extra = sent.notified ? ` ${sent.notified} back-in-stock alert${sent.notified === 1 ? '' : 's'} sent.` : '';
  res.status(201).json({ success: true, message: `Added ${qty} unit(s) – ${p.name} now has ${balance} in stock.${extra}`, restock: view(r), stock: balance });
});

/** POST /api/admin/restocks/:id/receive */
export const receive = asyncHandler(async (req, res) => {
  if (!mongoose.isValidObjectId(req.params.id)) return fail(res, 'Restock order not found', 404);
  const note = str(req.body?.note, 200);
  const input = Array.isArray(req.body?.lines) ? req.body.lines : [];
  const actor = await adminActor(req);
  let result;
  try {
    await mongoose.connection.transaction(async (session) => {
      const r = await Restock.findById(req.params.id).session(session);
      if (!r) throw Object.assign(new StockError('Restock order not found'), { status: 404 });
      if (!OPEN_RESTOCK.includes(r.status)) throw new StockError(`This restock order is already ${r.status}.`);
      const lines = [];
      for (const l of input) {
        const qty = int(l.qty);
        if (!qty) continue;
        const item = r.items.find((x) => x.product_id === int(l.product_id));
        if (!item) throw new StockError('A received line does not belong to this restock order.');
        const left = item.qty_ordered - item.qty_received;
        if (!Number.isInteger(qty) || qty < 0) throw new StockError('Received quantities must be whole numbers.');
        if (qty > left) throw new StockError(`${item.product_name}: only ${left} unit(s) left to receive – you entered ${qty}.`);
        lines.push({ item, product_id: item.product_id, product_name: item.product_name, qty });
      }
      if (!lines.length) throw new StockError('Enter how many units arrived for at least one line.');
      // optimistic lock: a concurrent receipt bumps `receipts` first and this one aborts
      const n = r.receipts;
      const locked = await Restock.updateOne({ _id: r._id, receipts: n }, { $inc: { receipts: 1 } }, { session });
      if (!locked.modifiedCount) throw new StockError('This restock order was just updated by someone else. Reload and try again.');
      const booked = await receiveRestock(r, lines, n + 1, session, actor, note ? `Restock ${r.restock_number} · ${note}` : '');
      for (const l of lines) l.item.qty_received += l.qty;
      const done = r.items.every((x) => x.qty_received >= x.qty_ordered);
      r.receipts = n + 1;
      r.status = done ? 'received' : 'partial';
      r.last_received_at = new Date();
      if (done) r.received_at = r.last_received_at;
      r.history.push({ action: 'received', by: actor.name, note: note || (done ? 'All units received' : 'Partial delivery'), lines: booked });
      await r.save({ session });
      result = { r, units: booked.reduce((s, x) => s + x.qty, 0), done };
    });
  } catch (e) {
    if (e instanceof StockError) return fail(res, e.message, e.status === 404 ? 404 : 409);
    throw e;
  }
  const sent = await processStockAlerts({ productIds: [...new Set(result.r.items.map((l) => l.product_id))] }).catch(() => ({ notified: 0 }));
  const extra = sent.notified ? ` ${sent.notified} back-in-stock alert${sent.notified === 1 ? '' : 's'} sent.` : '';
  res.json({ success: true, message: `${result.units} unit(s) added to stock.${result.done ? ' Restock order fully received.' : ''}${extra}`, restock: view(result.r) });
});

/** POST /api/admin/restocks/:id/cancel */
export const cancel = asyncHandler(async (req, res) => {
  if (!mongoose.isValidObjectId(req.params.id)) return fail(res, 'Restock order not found', 404);
  const reason = str(req.body?.reason, 200);
  if (reason.length < 3) return fail(res, 'Add a short reason (e.g. "Supplier out of stock").');
  const actor = await adminActor(req);
  const now = new Date();
  const r = await Restock.findOneAndUpdate(
    { _id: req.params.id, status: { $in: OPEN_RESTOCK } },
    { $set: { status: 'cancelled', cancelled_at: now, cancel_reason: reason }, $push: { history: { at: now, action: 'cancelled', by: actor.name, note: reason } } },
    { new: true }
  );
  if (!r) return fail(res, 'Only open restock orders can be cancelled.', 409);
  const got = r.items.reduce((s, l) => s + l.qty_received, 0);
  res.json({ success: true, message: `Restock order ${r.restock_number} cancelled.${got ? ` The ${got} unit(s) already received stay in stock.` : ''}`, restock: view(r) });
});
