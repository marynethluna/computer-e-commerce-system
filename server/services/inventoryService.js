/**
 * Inventory for orders – always called INSIDE a Mongo transaction together with the order update.
 *
 *   checkout        → reserve()  stock is taken atomically with a `stock >= qty` filter on the product or
 *                                on the exact variant (`variants.$elemMatch`) – concurrent checkouts can never
 *                                take more than what is left; the loser gets a StockError and its transaction
 *                                rolls back (order, stock and ledger rows together)
 *   seller confirms → commit()   reserved → committed (no second deduction); legacy/unreserved orders deduct here
 *   cancel / expire → release()  restores exactly what was taken, once (inventory_status + unique ledger ref)
 *   return received → restockReturn()  resellable item back on the shelf, once per return
 *   admin edit      → recordAdjustment()  ledger row for manual stock changes
 *
 * Every change writes a StockMovement row (quantity, type, order, balance after, who, when).
 * Products without variants follow Project A's bundle rules (qty × stock_multiplier, also taken from the
 * stock_product_id source).
 */
import Product, { findVariant, variantLabel } from '../models/Product.js';
import StockMovement from '../models/StockMovement.js';
import Order from '../models/Order.js';

export class StockError extends Error {
  name = 'StockError';
  status = 409;
}

const int = (v) => Math.max(0, Math.trunc(Number(v) || 0));
const SYSTEM = { type: 'system', name: 'System' };
const actorFields = (a = SYSTEM) => ({ actor_type: a.type || 'system', actor_name: a.name || '', actor_id: a.id ? String(a.id) : '' });

/** Order items → [{ product_id, sku, qty }] per stock-holding product / variant (merged). */
export async function planMoves(items, session = null) {
  const ids = [...new Set(items.map((i) => Number(i.product_id)))];
  const q = Product.find({ _id: { $in: ids } }, { stock_multiplier: 1, stock_product_id: 1, variants: 1 }).lean();
  const products = new Map((await (session ? q.session(session) : q)).map((p) => [p._id, p]));
  const moves = new Map();
  const add = (product_id, sku, qty) => {
    const k = `${product_id}|${sku}`;
    const m = moves.get(k) || { product_id, sku, qty: 0 };
    m.qty += qty;
    moves.set(k, m);
  };
  for (const it of items) {
    const p = products.get(Number(it.product_id));
    if (!p) continue; // product deleted since – nothing to move
    if (it.sku && p.variants?.length) {
      add(p._id, String(it.sku).toUpperCase(), int(it.quantity));
      continue;
    }
    const qty = int(it.quantity) * Math.max(1, int(p.stock_multiplier ?? 1));
    add(p._id, '', qty);
    if (p.stock_product_id && p.stock_product_id !== p._id) add(p.stock_product_id, '', qty);
  }
  return [...moves.values()];
}

/**
 * Atomic stock change for one product / variant. delta < 0 only succeeds when enough stock is left.
 * Returns { name, label, balance } or null when the guard failed (or the product/variant no longer exists).
 */
async function applyDelta({ product_id, sku }, delta, session) {
  const proj = { name: 1, stock: 1, variants: 1 };
  if (sku) {
    const match = { sku, ...(delta < 0 ? { stock: { $gte: -delta } } : {}) };
    const p = await Product.findOneAndUpdate({ _id: product_id, variants: { $elemMatch: match } }, { $inc: { 'variants.$.stock': delta, stock: delta } }, { new: true, session, projection: proj }).lean();
    if (!p) return null;
    const v = findVariant(p, sku);
    return { name: p.name, label: variantLabel(v), balance: v?.stock ?? null };
  }
  const p = await Product.findOneAndUpdate({ _id: product_id, ...(delta < 0 ? { stock: { $gte: -delta } } : {}) }, { $inc: { stock: delta } }, { new: true, session, projection: proj }).lean();
  return p ? { name: p.name, label: '', balance: p.stock } : null;
}

async function shortMessage({ product_id, sku, qty }, session) {
  const p = await Product.findById(product_id, { name: 1, stock: 1, variants: 1, is_active: 1 }).session(session).lean();
  if (!p) return `A product in your order (#${product_id}) is no longer sold.`;
  if (sku) {
    const v = findVariant(p, sku);
    if (!v) return `The selected option of ${p.name} is no longer available.`;
    return `Not enough stock for ${p.name} (${variantLabel(v)}): ${int(v.stock)} available, ${qty} requested.`;
  }
  return `Not enough stock for ${p.name}: ${int(p.stock)} available, ${qty} requested.`;
}

async function record(rows, session) {
  if (!rows.length) return;
  try {
    await StockMovement.insertMany(rows, { session, ordered: true });
  } catch (e) {
    if (e?.code === 11000) throw new StockError('This inventory change was already recorded for the order (duplicate prevented).');
    throw e;
  }
}

/** Take stock for the order's items (reserve at checkout or deduct on confirmation). */
async function take(order, session, type, actor) {
  const moves = await planMoves(order.items, session);
  const rows = [];
  for (const m of moves) {
    const r = await applyDelta(m, -m.qty, session);
    if (!r) throw new StockError(await shortMessage(m, session));
    rows.push({ product_id: m.product_id, product_name: r.name, sku: m.sku, variation: r.label, type, quantity: -m.qty, balance_after: r.balance, order_id: order._id, order_number: order.order_number, ref: `${order._id}:${type}:${m.product_id}:${m.sku}`, ...actorFields(actor) });
  }
  await record(rows, session);
  order.inventory_moves = moves;
  return { moves, rows };
}

/** Checkout. Returns the ledger rows (balances are used for low-stock alerts) or false if already held. */
export async function reserve(order, session, actor = SYSTEM) {
  if (['reserved', 'committed'].includes(order.inventory_status)) return false;
  const { rows } = await take(order, session, 'reserve', actor);
  order.inventory_status = 'reserved';
  return rows;
}

/** Seller confirmation: keep the reservation (no double deduction) or deduct now for unreserved orders. */
export async function commit(order, session, actor = SYSTEM) {
  if (order.inventory_status === 'committed') return false;
  if (order.inventory_status !== 'reserved') await take(order, session, 'deduct', actor);
  order.inventory_status = 'committed';
  return true;
}

/** Put the stock back exactly once (cancel before shipment / unpaid expiry). */
export async function release(order, session, actor = SYSTEM, note = '') {
  if (!['reserved', 'committed'].includes(order.inventory_status)) return false;
  const moves = order.inventory_moves?.length ? order.inventory_moves : await planMoves(order.items, session);
  const rows = [];
  for (const m of moves) {
    const r = await applyDelta({ product_id: m.product_id, sku: m.sku || '' }, int(m.qty), session);
    // a deleted product / variant cannot be restocked – still logged so the ledger explains the gap
    rows.push({ product_id: m.product_id, product_name: r?.name || '', sku: m.sku || '', variation: r?.label || '', type: 'release', quantity: r ? int(m.qty) : 0, balance_after: r?.balance ?? null, order_id: order._id, order_number: order.order_number, note: r ? note : `${note} (product or variation no longer exists – not restocked)`.trim(), ref: `${order._id}:release:${m.product_id}:${m.sku || ''}`, ...actorFields(actor) });
  }
  await record(rows, session);
  order.inventory_status = 'released';
  return true;
}

/** Returned item received in resellable condition → back into stock (once per return). */
export async function restockReturn(ret, qty, session, actor = SYSTEM) {
  const moves = await planMoves([{ product_id: ret.product_id, sku: ret.sku || '', quantity: qty }], session);
  const rows = [];
  for (const m of moves) {
    const r = await applyDelta(m, m.qty, session);
    rows.push({ product_id: m.product_id, product_name: r?.name || ret.product_name, sku: m.sku, variation: r?.label || ret.variation || '', type: 'return_restock', quantity: r ? m.qty : 0, balance_after: r?.balance ?? null, order_id: ret.order_id || null, order_number: ret.order_number, return_id: ret._id, note: `Return ${ret.request_number}`, ref: `${ret._id}:return_restock:${m.product_id}:${m.sku}`, ...actorFields(actor) });
  }
  await record(rows, session);
  return rows.reduce((n, r) => n + r.quantity, 0);
}

/**
 * Admin quick adjustment (restock / write-off): one atomic $inc (never below zero) + ledger row.
 * Returns the new balance; throws StockError when a write-off exceeds the stock on hand.
 */
export async function adjustStock(product, sku, delta, session, actor, note = '') {
  const d = Math.trunc(Number(delta) || 0);
  if (!d) return null;
  const r = await applyDelta({ product_id: product._id, sku }, d, session);
  if (!r) throw new StockError(sku ? 'Not enough stock on hand for this variation to remove that many units.' : 'Not enough stock on hand to remove that many units.');
  await record([{ product_id: product._id, product_name: r.name, sku, variation: r.label, type: 'adjustment', quantity: d, balance_after: r.balance, note, ...actorFields(actor) }], session);
  return r.balance;
}

/** Ledger rows for an admin stock edit (the caller already wrote the new values in the same transaction). */
export async function recordAdjustment(product, changes, actor, session) {
  const rows = changes
    .filter((c) => c.delta !== 0)
    .map((c) => ({ product_id: product._id, product_name: product.name, sku: c.sku || '', variation: c.label || '', type: c.type || 'adjustment', quantity: c.delta, balance_after: c.balance, note: c.note || '', ...actorFields(actor) }));
  await record(rows, session);
  return rows.length;
}

/** Units held by orders that are still waiting for seller confirmation, per product and per SKU. */
export async function reservedMap(productIds = null) {
  const match = { inventory_status: 'reserved', status: { $ne: 'cancelled' } };
  const rows = await Order.aggregate([
    { $match: match },
    { $unwind: '$inventory_moves' },
    ...(productIds ? [{ $match: { 'inventory_moves.product_id': { $in: productIds } } }] : []),
    { $group: { _id: { p: '$inventory_moves.product_id', s: { $ifNull: ['$inventory_moves.sku', ''] } }, qty: { $sum: '$inventory_moves.qty' } } },
  ]);
  const map = new Map(); // product_id → { total, bySku: { SKU: qty } }
  for (const r of rows) {
    const e = map.get(r._id.p) || { total: 0, bySku: {} };
    e.total += r.qty;
    if (r._id.s) e.bySku[r._id.s] = (e.bySku[r._id.s] || 0) + r.qty;
    map.set(r._id.p, e);
  }
  return map;
}

/** Stock check for the admin (New / Preparing): per item, can it still be fulfilled? */
export async function availability(order) {
  const held = ['reserved', 'committed'].includes(order.inventory_status);
  const ids = [...new Set(order.items.map((i) => Number(i.product_id)))];
  const products = new Map((await Product.find({ _id: { $in: ids } }, { stock: 1, stock_multiplier: 1, stock_product_id: 1, variants: 1 }).lean()).map((p) => [p._id, p]));
  const sources = new Map(
    (await Product.find({ _id: { $in: [...products.values()].map((p) => p.stock_product_id).filter(Boolean) } }, { stock: 1 }).lean()).map((p) => [p._id, p])
  );
  const items = order.items.map((it) => {
    const p = products.get(Number(it.product_id));
    if (it.sku && p?.variants?.length) {
      const v = findVariant(p, it.sku);
      const stock = v ? int(v.stock) : 0;
      return { product_id: it.product_id, sku: it.sku, needed: int(it.quantity), stock, reserved: held, ok: Boolean(v) && (held || stock >= int(it.quantity)) };
    }
    const needed = int(it.quantity) * Math.max(1, int(p?.stock_multiplier ?? 1));
    const src = p?.stock_product_id ? sources.get(p.stock_product_id) : null;
    const stock = p ? Math.min(int(p.stock), src ? int(src.stock) : Infinity) : 0;
    return { product_id: it.product_id, sku: '', needed, stock, reserved: held, ok: Boolean(p) && (held || stock >= needed) };
  });
  return { held, ok: items.every((i) => i.ok), items };
}
