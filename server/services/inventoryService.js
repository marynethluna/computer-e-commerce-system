/**
 * Inventory for orders – always called INSIDE a Mongo transaction together with the order update.
 *
 *   checkout        → reserve()  stock is taken atomically with a `stock >= qty` filter on the product –
 *                                concurrent checkouts can never take more than what is left; the loser gets a
 *                                StockError and its transaction rolls back (order, stock and ledger rows together)
 *   seller confirms → commit()   reserved → committed (no second deduction); legacy/unreserved orders deduct here
 *   cancel / expire → release()  restores exactly what was taken, once (inventory_status + unique ledger ref)
 *   return received → restockReturn()  resellable item back on the shelf, once per return
 *   admin edit      → recordAdjustment()  ledger row for manual stock changes
 *
 * Every change writes a StockMovement row (quantity, type, order, balance after, who, when).
 * Products follow Project A's bundle rules (qty × stock_multiplier, also taken from the stock_product_id source).
 */
import Product from '../models/Product.js';
import StockMovement from '../models/StockMovement.js';
import Order from '../models/Order.js';

export class StockError extends Error {
  name = 'StockError';
  status = 409;
}

const int = (v) => Math.max(0, Math.trunc(Number(v) || 0));
const SYSTEM = { type: 'system', name: 'System' };
const actorFields = (a = SYSTEM) => ({ actor_type: a.type || 'system', actor_name: a.name || '', actor_id: a.id ? String(a.id) : '' });

/** Order items → [{ product_id, qty }] per stock-holding product (merged). */
export async function planMoves(items, session = null) {
  const ids = [...new Set(items.map((i) => Number(i.product_id)))];
  const q = Product.find({ _id: { $in: ids } }, { stock_multiplier: 1, stock_product_id: 1 }).lean();
  const products = new Map((await (session ? q.session(session) : q)).map((p) => [p._id, p]));
  const moves = new Map();
  const add = (product_id, qty) => {
    const m = moves.get(product_id) || { product_id, qty: 0 };
    m.qty += qty;
    moves.set(product_id, m);
  };
  for (const it of items) {
    const p = products.get(Number(it.product_id));
    if (!p) continue; // product deleted since – nothing to move
    const qty = int(it.quantity) * Math.max(1, int(p.stock_multiplier ?? 1));
    add(p._id, qty);
    if (p.stock_product_id && p.stock_product_id !== p._id) add(p.stock_product_id, qty);
  }
  return [...moves.values()];
}

/**
 * Atomic stock change for one product. delta < 0 only succeeds when enough stock is left.
 * Returns { name, balance } or null when the guard failed (or the product no longer exists).
 */
async function applyDelta({ product_id }, delta, session) {
  const p = await Product.findOneAndUpdate({ _id: product_id, ...(delta < 0 ? { stock: { $gte: -delta } } : {}) }, { $inc: { stock: delta } }, { new: true, session, projection: { name: 1, stock: 1 } }).lean();
  return p ? { name: p.name, balance: p.stock } : null;
}

async function shortMessage({ product_id, qty }, session) {
  const p = await Product.findById(product_id, { name: 1, stock: 1 }).session(session).lean();
  if (!p) return `A product in your order (#${product_id}) is no longer sold.`;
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
    rows.push({ product_id: m.product_id, product_name: r.name, type, quantity: -m.qty, balance_after: r.balance, order_id: order._id, order_number: order.order_number, ref: `${order._id}:${type}:${m.product_id}`, ...actorFields(actor) });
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
  const stored = order.inventory_moves?.length ? order.inventory_moves : await planMoves(order.items, session);
  // merged per product (orders placed before variations were removed may hold several rows per product)
  const merged = new Map();
  for (const m of stored) merged.set(Number(m.product_id), (merged.get(Number(m.product_id)) || 0) + int(m.qty));
  const rows = [];
  for (const [product_id, qty] of merged) {
    const r = await applyDelta({ product_id }, qty, session);
    // a deleted product cannot be restocked – still logged so the ledger explains the gap
    rows.push({ product_id, product_name: r?.name || '', type: 'release', quantity: r ? qty : 0, balance_after: r?.balance ?? null, order_id: order._id, order_number: order.order_number, note: r ? note : `${note} (product no longer exists – not restocked)`.trim(), ref: `${order._id}:release:${product_id}`, ...actorFields(actor) });
  }
  await record(rows, session);
  order.inventory_status = 'released';
  return true;
}

/** Returned item received in resellable condition → back into stock (once per return). */
export async function restockReturn(ret, qty, session, actor = SYSTEM) {
  const moves = await planMoves([{ product_id: ret.product_id, quantity: qty }], session);
  const rows = [];
  for (const m of moves) {
    const r = await applyDelta(m, m.qty, session);
    rows.push({ product_id: m.product_id, product_name: r?.name || ret.product_name, type: 'return_restock', quantity: r ? m.qty : 0, balance_after: r?.balance ?? null, order_id: ret.order_id || null, order_number: ret.order_number, return_id: ret._id, note: `Return ${ret.request_number}`, ref: `${ret._id}:return_restock:${m.product_id}`, ...actorFields(actor) });
  }
  await record(rows, session);
  return rows.reduce((n, r) => n + r.quantity, 0);
}

/**
 * Admin quick adjustment (restock / write-off): one atomic $inc (never below zero) + ledger row.
 * Returns the new balance; throws StockError when a write-off exceeds the stock on hand.
 */
export async function adjustStock(product, delta, session, actor, note = '') {
  const d = Math.trunc(Number(delta) || 0);
  if (!d) return null;
  const r = await applyDelta({ product_id: product._id }, d, session);
  if (!r) throw new StockError('Not enough stock on hand to remove that many units.');
  await record([{ product_id: product._id, product_name: r.name, type: 'adjustment', quantity: d, balance_after: r.balance, note, ...actorFields(actor) }], session);
  return r.balance;
}

/**
 * Restock (one-click quick restock, or receiving an older supplier order): add the units (atomic $inc) + one "restock" ledger row per line.
 * `receiptNo` makes the ledger ref unique, so the same receipt can never be booked twice.
 * lines = [{ product_id, qty }] → [{ product_id, qty, balance_after }]
 */
export async function receiveRestock(restock, lines, receiptNo, session, actor = SYSTEM, note = '') {
  const rows = [];
  const out = [];
  for (const l of lines) {
    const q = int(l.qty);
    if (!q) continue;
    const r = await applyDelta({ product_id: l.product_id }, q, session);
    if (!r) throw new StockError(`${l.product_name || `Product #${l.product_id}`} no longer exists – remove it from the receipt.`);
    rows.push({ product_id: l.product_id, product_name: r.name, type: 'restock', quantity: q, balance_after: r.balance, restock_id: restock._id, restock_number: restock.restock_number, note: note || `Restock ${restock.restock_number}`, ref: `${restock._id}:restock:${receiptNo}:${l.product_id}`, ...actorFields(actor) });
    out.push({ product_id: l.product_id, qty: q, balance_after: r.balance });
  }
  await record(rows, session);
  return out;
}

/** Ledger rows for an admin stock edit (the caller already wrote the new values in the same transaction). */
export async function recordAdjustment(product, changes, actor, session) {
  const rows = changes
    .filter((c) => c.delta !== 0)
    .map((c) => ({ product_id: product._id, product_name: product.name, type: c.type || 'adjustment', quantity: c.delta, balance_after: c.balance, note: c.note || '', ...actorFields(actor) }));
  await record(rows, session);
  return rows.length;
}

/** Units held by orders that are still waiting for seller confirmation, per product → qty. */
export async function reservedMap(productIds = null) {
  const match = { inventory_status: 'reserved', status: { $ne: 'cancelled' } };
  const rows = await Order.aggregate([
    { $match: match },
    { $unwind: '$inventory_moves' },
    ...(productIds ? [{ $match: { 'inventory_moves.product_id': { $in: productIds } } }] : []),
    { $group: { _id: '$inventory_moves.product_id', qty: { $sum: '$inventory_moves.qty' } } },
  ]);
  return new Map(rows.map((r) => [r._id, r.qty]));
}

/** Stock check for the admin (New / Preparing): per item, can it still be fulfilled? */
export async function availability(order) {
  const held = ['reserved', 'committed'].includes(order.inventory_status);
  const ids = [...new Set(order.items.map((i) => Number(i.product_id)))];
  const products = new Map((await Product.find({ _id: { $in: ids } }, { stock: 1, stock_multiplier: 1, stock_product_id: 1 }).lean()).map((p) => [p._id, p]));
  const sources = new Map(
    (await Product.find({ _id: { $in: [...products.values()].map((p) => p.stock_product_id).filter(Boolean) } }, { stock: 1 }).lean()).map((p) => [p._id, p])
  );
  const items = order.items.map((it) => {
    const p = products.get(Number(it.product_id));
    const needed = int(it.quantity) * Math.max(1, int(p?.stock_multiplier ?? 1));
    const src = p?.stock_product_id ? sources.get(p.stock_product_id) : null;
    const stock = p ? Math.min(int(p.stock), src ? int(src.stock) : Infinity) : 0;
    return { product_id: it.product_id, needed, stock, reserved: held, ok: Boolean(p) && (held || stock >= needed) };
  });
  return { held, ok: items.every((i) => i.ok), items };
}
