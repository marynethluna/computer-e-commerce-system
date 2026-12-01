/**
 * One-time, idempotent removal of the old product-variations data (runs at API start-up and via
 * `npm run remove-variations`). Safe to run repeatedly – it only touches documents that still carry variation
 * fields, and does nothing on a database that never had them.
 *
 *   products        variants[] and sku removed. Stock = units of the ACTIVE options (inactive options were not
 *                   for sale – the difference is written to the stock ledger as an adjustment). Price = the lowest
 *                   active option price (what the store already showed as "from").
 *   cart_items      one line per customer + product (quantities of several options added up), sku removed
 *   orders          items keep their history: the option label is appended to the product name, e.g.
 *                   "Keychron K2 Wireless Mechanical Keyboard (RGB · Brown)"; sku / variation / attributes removed;
 *                   inventory_moves merged per product (so cancelling an old order puts the units back correctly)
 *   returns         same as order items
 *   restocks        lines for several options of one product merged into one line per product
 *   stock_movements option label appended to the product name, sku / variation removed
 *   indexes         variants.sku_1 (products) and user_id_1_product_id_1_sku_1 (cart_items) dropped
 *
 * Uses the raw collections (not the models) because the models no longer know these fields.
 */
import mongoose from 'mongoose';

const withLabel = (name, label) => {
  const n = String(name || '');
  const l = String(label || '').trim();
  return l && !n.includes(`(${l})`) ? `${n} (${l})` : n;
};
const labelOf = (v) => (v?.attributes || []).map((a) => a?.value).filter(Boolean).join(' · ');
const num = (v) => Math.max(0, Math.trunc(Number(v) || 0));

async function dropIndex(col, name, out) {
  try {
    const idx = await col.indexes();
    if (idx.some((i) => i.name === name)) {
      await col.dropIndex(name);
      out.indexes.push(`${col.collectionName}.${name}`);
    }
  } catch (e) {
    if (e?.codeName !== 'NamespaceNotFound') throw e;
  }
}

export async function removeVariations({ dryRun = false, log = () => {} } = {}) {
  const db = mongoose.connection.db;
  const out = { products: 0, written_off: 0, carts_merged: 0, cart_rows: 0, orders: 0, returns: 0, restocks: 0, movements: 0, indexes: [] };

  /* ── products ── */
  const products = db.collection('products');
  const ledger = db.collection('stock_movements');
  const list = await products.find({ $or: [{ variants: { $exists: true } }, { sku: { $exists: true } }] }, { projection: { name: 1, price: 1, stock: 1, variants: 1 } }).toArray();
  for (const p of list) {
    const vs = Array.isArray(p.variants) ? p.variants : [];
    const set = {};
    if (vs.length) {
      const live = vs.filter((v) => v.is_active !== false);
      const stock = live.reduce((n, v) => n + num(v.stock), 0);
      const prices = (live.length ? live : vs).map((v) => Number(v.price)).filter((x) => x > 0);
      if (prices.length) set.price = Math.min(...prices);
      set.stock = stock;
      const off = num(p.stock) - stock;
      if (off > 0) {
        const names = vs.filter((v) => v.is_active === false && num(v.stock)).map((v) => labelOf(v) || v.sku).join(', ');
        out.written_off += off;
        if (!dryRun) {
          await ledger.insertOne({ product_id: p._id, product_name: p.name, type: 'adjustment', quantity: -off, balance_after: stock, note: `Variations removed – ${off} unit(s) of inactive option(s) not carried over${names ? `: ${names}` : ''}`, actor_type: 'system', actor_name: 'System', actor_id: '', at: new Date() });
        }
      }
      log(`  • ${p.name}: ${vs.length} option(s) → one product, stock ${set.stock}, price ₱${set.price ?? p.price}`);
    }
    if (!dryRun) await products.updateOne({ _id: p._id }, { $set: set, $unset: { variants: '', sku: '' } });
    out.products += 1;
  }
  if (!dryRun) await dropIndex(products, 'variants.sku_1', out);

  /* ── cart_items: one row per user + product ── */
  const carts = db.collection('cart_items');
  const dupes = await carts.aggregate([
    { $group: { _id: { u: '$user_id', p: '$product_id' }, ids: { $push: '$_id' }, qty: { $sum: '$quantity' }, n: { $sum: 1 } } },
    { $match: { n: { $gt: 1 } } },
  ]).toArray();
  for (const d of dupes) {
    out.carts_merged += 1;
    if (dryRun) continue;
    const [keep, ...rest] = d.ids;
    await carts.updateOne({ _id: keep }, { $set: { quantity: d.qty } });
    await carts.deleteMany({ _id: { $in: rest } });
  }
  if (!dryRun) {
    out.cart_rows = (await carts.updateMany({ sku: { $exists: true } }, { $unset: { sku: '' } })).modifiedCount;
    await dropIndex(carts, 'user_id_1_product_id_1_sku_1', out);
  } else out.cart_rows = await carts.countDocuments({ sku: { $exists: true } });

  /* ── orders ── */
  const orders = db.collection('orders');
  const oq = { $or: [{ 'items.sku': { $exists: true } }, { 'items.variation': { $exists: true } }, { 'items.attributes': { $exists: true } }, { 'inventory_moves.sku': { $exists: true } }] };
  for await (const o of orders.find(oq, { projection: { items: 1, inventory_moves: 1 } })) {
    const items = (o.items || []).map((it) => {
      const { sku, variation, attributes, ...rest } = it; // eslint-disable-line no-unused-vars
      return { ...rest, product_name: withLabel(it.product_name, variation) };
    });
    const merged = new Map();
    for (const m of o.inventory_moves || []) merged.set(Number(m.product_id), (merged.get(Number(m.product_id)) || 0) + num(m.qty));
    out.orders += 1;
    if (!dryRun) await orders.updateOne({ _id: o._id }, { $set: { items, inventory_moves: [...merged].map(([product_id, qty]) => ({ product_id, qty })) } });
  }

  /* ── return requests ── */
  const returns = db.collection('return_requests');
  for await (const r of returns.find({ $or: [{ sku: { $exists: true } }, { variation: { $exists: true } }] }, { projection: { product_name: 1, variation: 1 } })) {
    out.returns += 1;
    if (!dryRun) await returns.updateOne({ _id: r._id }, { $set: { product_name: withLabel(r.product_name, r.variation) }, $unset: { sku: '', variation: '' } });
  }

  /* ── restock orders: one line per product ── */
  const restocks = db.collection('restocks');
  for await (const r of restocks.find({ $or: [{ 'items.sku': { $exists: true } }, { 'items.variation': { $exists: true } }, { 'history.lines.sku': { $exists: true } }] })) {
    const byProduct = new Map();
    for (const it of r.items || []) {
      const { sku, variation, ...rest } = it; // eslint-disable-line no-unused-vars
      const cur = byProduct.get(it.product_id);
      if (!cur) byProduct.set(it.product_id, { ...rest, _cost: (Number(it.unit_cost) || 0) * num(it.qty_ordered) });
      else {
        cur.qty_ordered += num(it.qty_ordered);
        cur.qty_received += num(it.qty_received);
        cur._cost += (Number(it.unit_cost) || 0) * num(it.qty_ordered);
      }
    }
    const items = [...byProduct.values()].map(({ _cost, ...it }) => ({ ...it, unit_cost: it.qty_ordered ? Math.round((_cost / it.qty_ordered) * 100) / 100 : 0 }));
    const history = (r.history || []).map((h) => (h.lines ? { ...h, lines: h.lines.map(({ sku, label, ...l }) => l) } : h)); // eslint-disable-line no-unused-vars
    out.restocks += 1;
    if (!dryRun) await restocks.updateOne({ _id: r._id }, { $set: { items, history } });
  }

  /* ── stock ledger ── */
  const mq = { $or: [{ sku: { $exists: true } }, { variation: { $exists: true } }] };
  if (dryRun) out.movements = await ledger.countDocuments(mq);
  else {
    const res = await ledger.updateMany(mq, [
      { $set: { product_name: { $cond: [{ $gt: [{ $strLenCP: { $ifNull: ['$variation', ''] } }, 0] }, { $concat: [{ $ifNull: ['$product_name', ''] }, ' (', '$variation', ')'] }, '$product_name'] } } },
      { $unset: ['sku', 'variation'] },
    ]);
    out.movements = res.modifiedCount;
  }

  out.changed = out.products + out.carts_merged + out.cart_rows + out.orders + out.returns + out.restocks + out.movements + out.indexes.length > 0;
  return out;
}

export function describe(out) {
  return `${out.products} product(s), ${out.carts_merged} merged cart line(s), ${out.orders} order(s), ${out.returns} return(s), ${out.restocks} restock order(s), ${out.movements} ledger row(s)${out.written_off ? `, ${out.written_off} inactive unit(s) written off` : ''}${out.indexes.length ? `; dropped ${out.indexes.join(', ')}` : ''}`;
}
