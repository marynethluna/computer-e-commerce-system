/** Port of Project A Admin\ProductController + PromotionController. */
import mongoose from 'mongoose';
import Product from '../../models/Product.js';
import StockMovement from '../../models/StockMovement.js';
import { reservedMap, recordAdjustment, adjustStock, StockError } from '../../services/inventoryService.js';
import { adminActor } from '../../services/orderService.js';
import Promotion from '../../models/Promotion.js';
import ClaimedCoupon from '../../models/ClaimedCoupon.js';
import { heldSlots, isLimited, syncFullyRedeemed } from '../../services/promoService.js';
import { asyncHandler } from '../../helpers/asyncHandler.js';
import { saveDataUrl, removeUpload } from '../../helpers/uploads.js';
import { LOW_STOCK } from './dashboardController.js';
import StockAlert from '../../models/StockAlert.js';
import OutboundMessage from '../../models/OutboundMessage.js';
import { suggestReplacement, isSellable, redirectFor } from '../../services/catalogRules.js';
import { processStockAlerts, waitingCounts } from '../../services/stockAlertService.js';

const fail = (res, message, status = 422) => res.status(status).json({ success: false, message });
export const CATEGORIES = ['Monitor', 'GPU', 'CPU', 'RAM', 'Keyboard', 'Mouse', 'Headset'];
const slugify = (s) => String(s).toLowerCase().normalize('NFKD').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 80);

/* ───────────── Products ───────────── */
export const listProducts = asyncHandler(async (req, res) => {
  const { search = '', category = '', stock = '', status = '' } = req.query;
  const q = {};
  if (search) q.$or = [{ name: new RegExp(String(search).replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'i') }, { brand: new RegExp(String(search).replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'i') }];
  if (category) q.category = category;
  if (status === 'active') Object.assign(q, { is_active: true, discontinued_at: null });
  if (status === 'inactive') q.$and = [{ $or: [{ is_active: false }, { discontinued_at: { $ne: null } }] }];
  if (status === 'discontinued') q.discontinued_at = { $ne: null };
  if (stock === 'out') q.stock = 0;
  if (stock === 'attention') q.stock = { $lte: LOW_STOCK }; // needs restock = out of stock + low stock
  if (stock === 'low') q.stock = { $gt: 0, $lte: LOW_STOCK };
  if (stock === 'available') q.stock = { $gt: LOW_STOCK };
  const [docs, all, reserved] = await Promise.all([Product.find(q).sort({ _id: 1 }), Product.find().select('stock is_active discontinued_at name').lean(), reservedMap()]);
  const alerts = await waitingCounts(docs.map((d) => d._id));
  const names = new Map(all.map((p) => [p._id, p.name]));
  // on hand = `stock` (already excludes reserved units); reserved = held by orders waiting for confirmation
  const rows = docs.map((d) => {
    const p = d.toJSON();
    p.reserved = reserved.get(p.id) || 0;
    p.alerts_waiting = alerts.get(p.id) || 0;
    if (p.replacement_product_id) p.replacement_name = names.get(p.replacement_product_id) || `#${p.replacement_product_id}`;
    return p;
  });
  res.json({
    stats: {
      total: all.length,
      available: all.filter((p) => p.stock > LOW_STOCK).length,
      lowStock: all.filter((p) => p.stock > 0 && p.stock <= LOW_STOCK).length,
      outOfStock: all.filter((p) => p.stock <= 0).length,
      active: all.filter((p) => p.is_active && !p.discontinued_at).length,
      discontinued: all.filter((p) => p.discontinued_at).length,
    },
    lowStockThreshold: LOW_STOCK,
    categories: CATEGORIES,
    products: rows,
  });
});

/** Specs arrive as [{label, value}] rows; blank rows are dropped. */
function readSpecs(raw) {
  if (raw === undefined || raw === null) return [undefined, null]; // not sent → keep the current sheet
  if (!Array.isArray(raw)) return [null, 'Specifications must be a list.'];
  const rows = raw
    .map((r) => ({ label: String(r?.label ?? '').trim(), value: String(r?.value ?? '').trim() }))
    .filter((r) => r.label || r.value);
  if (rows.length > 40) return [null, 'Please keep the specifications to 40 rows or fewer.'];
  const bad = rows.find((r) => !r.label || !r.value);
  if (bad) return [null, `Specification "${bad.label || bad.value}" needs both a name and a value (use "Name: Value").`];
  if (rows.some((r) => r.label.length > 40 || r.value.length > 200)) return [null, 'Specification names must be ≤ 40 characters and values ≤ 200.'];
  return [rows, null];
}

/**
 * Expected restock date from the admin form: '' / null → none, 'YYYY-MM-DD' → that day (noon Manila time, so it
 * reads as the same calendar day everywhere). Past dates are rejected – shoppers must never see a stale promise.
 */
const manilaDay = (d) => new Date(new Date(d).getTime() + 8 * 3600e3).toISOString().slice(0, 10);
export function readRestockDate(raw, label = 'Restock date', prev = null) {
  if (raw === undefined) return [undefined, null];
  if (raw === null || raw === '') return [null, null];
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(String(raw));
  // unchanged value → keep it (or quietly drop it once that day has passed) so old dates never block a save
  if (m && prev && manilaDay(prev) === `${m[1]}-${m[2]}-${m[3]}`) return [manilaDay(prev) < manilaDay(Date.now()) ? null : prev, null];
  const d = m ? new Date(`${m[1]}-${m[2]}-${m[3]}T12:00:00+08:00`) : null;
  if (!d || Number.isNaN(d.getTime()) || d.toISOString().slice(0, 10) !== `${m[1]}-${m[2]}-${m[3]}`) return [null, `${label} must be a valid date.`];
  const today = manilaDay(Date.now());
  if (`${m[1]}-${m[2]}-${m[3]}` < today) return [null, `${label} can't be in the past.`];
  if (d.getTime() - Date.now() > 2 * 365 * 864e5) return [null, `${label} must be within the next 2 years.`];
  return [d, null];
}

async function readProduct(b, existing) {
  const name = String(b.name ?? '').trim(), brand = String(b.brand ?? '').trim(), description = String(b.description ?? '').trim();
  const price = Number(b.price), stock = Number(b.stock);
  if (name.length < 3 || name.length > 100) return [null, 'Product name must be 3–100 characters.'];
  if (!brand || brand.length > 50) return [null, 'Please enter the brand.'];
  if (!CATEGORIES.includes(b.category)) return [null, 'Please choose a category.'];
  if (!Number.isFinite(price) || price <= 0 || price > 1_000_000) return [null, 'Price must be a positive amount.'];
  if (!Number.isInteger(stock) || stock < 0 || stock > 100000) return [null, 'Stock quantity must be a whole number (0 or more).'];
  if (description.length > 3000) return [null, 'Description is too long.'];
  if (!existing && !b.image) return [null, 'Please upload a product image.'];
  const [specs, specErr] = readSpecs(b.specs);
  if (specErr) return [null, specErr];
  const [restock, restockErr] = readRestockDate(b.restock_date, 'Expected restock date', existing?.restock_date);
  if (restockErr) return [null, restockErr];
  return [{ name, brand, category: b.category, description, ...(specs ? { specs } : {}), price, stock, is_best_seller: Boolean(b.is_best_seller), is_new: Boolean(b.is_new), is_featured: Boolean(b.is_featured), is_active: b.is_active === undefined ? true : Boolean(b.is_active), ...(restock !== undefined ? { restock_date: restock } : {}) }, null];
}

/**
 * Discontinue / reinstate (edit form). b.discontinued (bool), b.replacement = 'auto' | 'category' | <product id>,
 * b.discontinued_reason. Returns the fields to set, or an error. 'auto' picks the closest active product now
 * (same category, nearest price, in stock preferred) and stores it, so the 301 target is stable.
 */
async function readLifecycle(b, cur) {
  if (b.discontinued === undefined) return [{}, null];
  if (!b.discontinued) return [{ discontinued_at: null, discontinued_reason: '', replacement_product_id: null }, null];
  const reason = String(b.discontinued_reason ?? cur.discontinued_reason ?? '').trim().slice(0, 200);
  const choice = b.replacement === undefined || b.replacement === null || b.replacement === '' ? 'auto' : String(b.replacement);
  let replacement = null;
  if (choice === 'auto') replacement = (await suggestReplacement(cur))?._id ?? null;
  else if (choice !== 'category') {
    const target = await Product.findById(Number(choice)).lean();
    if (!target || target._id === cur._id) return [null, 'Choose another product as the replacement.'];
    if (!isSellable(target)) return [null, `${target.name} is not on sale – choose an active product, or redirect to the category.`];
    replacement = target._id;
  }
  return [{ discontinued_at: cur.discontinued_at || new Date(), discontinued_reason: reason, replacement_product_id: replacement, is_featured: false }, null];
}

export const createProduct = asyncHandler(async (req, res) => {
  const [data, err] = await readProduct(req.body || {}, null);
  if (err) return fail(res, err);
  const last = await Product.findOne().sort({ _id: -1 }).select('_id').lean();
  const id = (last?._id || 0) + 1;
  const image = await saveDataUrl(req.body.image, 'products');
  const actor = await adminActor(req);
  let product;
  await mongoose.connection.transaction(async (session) => {
    product = new Product({ _id: id, ...data, image, slug: `${slugify(data.name)}-${id}` });
    await product.save({ session });
    // opening balance in the stock ledger
    await recordAdjustment(product, [{ delta: product.stock, balance: product.stock, type: 'initial', note: 'Opening stock' }], actor, session);
  });
  res.status(201).json({ success: true, message: `${product.name} added.`, product });
});

export const updateProduct = asyncHandler(async (req, res) => {
  const product = await Product.findById(Number(req.params.id));
  if (!product) return fail(res, 'Product not found', 404);
  // Stock is NOT edited here: new units come in through Restocking (receive), damaged/lost units are written off
  // under Products → Stock, and orders move it automatically – so every change has its own ledger entry.
  const [data, err] = await readProduct({ ...(req.body || {}), stock: product.stock }, product);
  if (err) return fail(res, err);
  delete data.stock;
  if (req.body.image) {
    const url = await saveDataUrl(req.body.image, 'products');
    await removeUpload(product.image);
    product.image = url;
  }
  const [life, lifeErr] = await readLifecycle(req.body || {}, product);
  if (lifeErr) return fail(res, lifeErr);
  // a rename changes the URL – remember the old one so it keeps working (301 → new slug)
  const prevSlugs = new Set(product.previous_slugs || []);
  if (data.name !== product.name) {
    if (product.slug) prevSlugs.add(product.slug);
    product.slug = `${slugify(data.name)}-${product._id}`;
    prevSlugs.delete(product.slug);
  }
  // Only catalogue fields are written ($set) – the live stock counter is never overwritten by a stale form.
  const saved = await Product.findByIdAndUpdate(product._id, { $set: { ...data, ...life, image: product.image, slug: product.slug, previous_slugs: [...prevSlugs].slice(-20) } }, { new: true, runValidators: true });
  // back in stock → send waiting alerts now; discontinued → close them (with the replacement link)
  await processStockAlerts({ productIds: [saved._id] }).catch((e) => console.warn('Stock alerts failed:', e.message));
  const msg = life.discontinued_at && !product.discontinued_at
    ? `${saved.name} is discontinued – removed from the store; its page now redirects to ${(await redirectFor(saved)).url}.`
    : life.discontinued_at === null && product.discontinued_at ? `${saved.name} is back on sale.` : `${saved.name} updated.`;
  res.json({ success: true, message: msg, product: saved });
});

/** GET /api/admin/products/:id/stock – stock ledger (latest first) + reserved units */
export const stockHistory = asyncHandler(async (req, res) => {
  const id = Number(req.params.id);
  const product = await Product.findById(id).lean();
  if (!product) return fail(res, 'Product not found', 404);
  const [rows, reserved] = await Promise.all([StockMovement.find({ product_id: id }).sort({ at: -1, _id: -1 }).limit(300).lean(), reservedMap([id])]);
  res.json({ product: { id, name: product.name, stock: product.stock }, reserved: reserved.get(id) || 0, movements: rows.map((m) => ({ ...m, id: m._id })) });
});

/**
 * POST /api/admin/products/:id/stock { quantity (negative), note } – write-off of damaged / lost / missing units.
 * Atomic and logged. New stock is added through Restocking (Restock → Confirm), not here.
 */
export const adjustProductStock = asyncHandler(async (req, res) => {
  const b = req.body || {};
  const product = await Product.findById(Number(req.params.id)).lean();
  if (!product) return fail(res, 'Product not found', 404);
  const qty = Number(b.quantity);
  if (!Number.isInteger(qty) || qty === 0 || Math.abs(qty) > 100000) return fail(res, 'Enter a whole number of units to write off.');
  if (qty > 0) return fail(res, 'New stock is added through Restocking: click Restock on the product and confirm the quantity.');
  const note = String(b.note ?? '').trim().slice(0, 200);
  if (note.length < 3) return fail(res, 'Add a short reason (e.g. "Damaged in storage" or "Missing after stock count").');
  const actor = await adminActor(req);
  let balance;
  try {
    await mongoose.connection.transaction(async (session) => {
      balance = await adjustStock(product, qty, session, actor, note);
    });
  } catch (e) {
    if (e instanceof StockError) return fail(res, e.message, 409);
    throw e;
  }
  res.json({ success: true, message: `Wrote off ${Math.abs(qty)} unit(s) – ${balance} available to sell.`, product: await Product.findById(product._id) });
});

/** GET /api/admin/products/:id/replacement – the closest active product (what 'auto' would pick right now). */
export const replacementSuggestion = asyncHandler(async (req, res) => {
  const product = await Product.findById(Number(req.params.id)).lean();
  if (!product) return fail(res, 'Product not found', 404);
  const s = await suggestReplacement(product);
  res.json({ suggestion: s ? { id: s._id, name: s.name, price: s.price, stock: s.stock, slug: s.slug } : null, category: product.category });
});

/** GET /api/admin/stock-alerts?product_id=&status=waiting|notified|closed – restock alert subscribers + their messages */
export const listStockAlerts = asyncHandler(async (req, res) => {
  const q = {};
  if (req.query.product_id) q.product_id = Number(req.query.product_id);
  if (['waiting', 'notified', 'closed'].includes(req.query.status)) q.status = req.query.status;
  const rows = await StockAlert.find(q).sort({ created_at: -1 }).limit(300).lean();
  const msgs = new Map((await OutboundMessage.find({ _id: { $in: rows.map((r) => r.message_id).filter(Boolean) } }, { status: 1, error: 1, sent_at: 1 }).lean()).map((m) => [String(m._id), m]));
  const counts = await StockAlert.aggregate([{ $match: req.query.product_id ? { product_id: Number(req.query.product_id) } : {} }, { $group: { _id: '$status', n: { $sum: 1 } } }]);
  res.json({
    alerts: rows.map((r) => ({ ...r, id: r._id, delivery: r.message_id ? msgs.get(String(r.message_id)) || null : null })),
    counts: Object.fromEntries(counts.map((c) => [c._id, c.n])),
    transport: process.env.MESSAGE_WEBHOOK_URL ? 'webhook' : 'log',
  });
});

/** POST /api/admin/stock-alerts/run – check every waiting alert now (also runs every minute). */
export const runStockAlerts = asyncHandler(async (_req, res) => {
  const r = await processStockAlerts();
  res.json({ success: true, ...r, message: r.notified || r.closed ? `${r.notified} back-in-stock message(s) sent, ${r.closed} alert(s) closed.` : 'Nothing to send – every waiting item is still out of stock.' });
});

export const toggleProduct = asyncHandler(async (req, res) => {
  const product = await Product.findById(Number(req.params.id));
  if (!product) return fail(res, 'Product not found', 404);
  if (product.discontinued_at) {
    // older "discontinued" products: Reactivate puts them back on sale (discontinuing is no longer offered in the admin – use Deactivate)
    Object.assign(product, { discontinued_at: null, discontinued_reason: '', replacement_product_id: null, is_active: true });
  } else product.is_active = !product.is_active;
  await product.save();
  res.json({ success: true, message: `${product.name} ${product.is_active ? 'activated' : 'deactivated'}.`, product });
});

export const deleteProduct = asyncHandler(async (req, res) => {
  const product = await Product.findByIdAndDelete(Number(req.params.id));
  if (!product) return fail(res, 'Product not found', 404);
  await removeUpload(product.image);
  res.json({ success: true, message: `${product.name} deleted. Past orders keep their item details.` });
});

/* ───────────── Promotions ───────────── */
export const listPromotions = asyncHandler(async (_req, res) => {
  await syncFullyRedeemed(); // fully redeemed codes show as switched off (also fixes codes redeemed before this rule)
  const [rows, claims] = await Promise.all([
    Promotion.find().sort({ created_at: -1 }),
    ClaimedCoupon.aggregate([{ $group: { _id: '$promotion_id', claimed: { $sum: 1 }, used: { $sum: { $cond: [{ $ifNull: ['$used_at', false] }, 1, 0] } } } }]),
  ]);
  const map = Object.fromEntries(claims.map((c) => [String(c._id), c]));
  const held = await heldSlots(rows.filter(isLimited).map((p) => p._id)); // slots taken toward Max uses
  res.json(rows.map((p) => ({ ...p.toJSON(), claimed: map[String(p._id)]?.claimed || 0, used: map[String(p._id)]?.used || 0, held: held.get(String(p._id)) || 0 })));
});

function readPromo(b) {
  const code = String(b.code ?? '').trim().toUpperCase();
  const value = Number(b.discount_value || 0), min = Number(b.min_order || 0);
  if (!/^[A-Z0-9_-]{3,20}$/.test(code)) return [null, 'Code must be 3–20 letters/numbers (no spaces).'];
  if (!['percentage', 'fixed'].includes(b.discount_type)) return [null, 'Choose percentage or fixed amount.'];
  if (!b.is_free_delivery && (!Number.isFinite(value) || value <= 0)) return [null, 'Enter a discount value (or enable Free Delivery).'];
  if (b.discount_type === 'percentage' && value > 100) return [null, 'Percentage cannot exceed 100%.'];
  if (!Number.isFinite(min) || min < 0) return [null, 'Minimum order must be 0 or more.'];
  const days = b.claimed_validity_days === '' || b.claimed_validity_days == null ? null : Number(b.claimed_validity_days);
  if (days !== null && (!Number.isInteger(days) || days < 1 || days > 365)) return [null, 'Claimed validity must be 1–365 days (or blank).'];
  const maxUses = b.max_uses === '' || b.max_uses == null ? null : Number(b.max_uses);
  if (maxUses !== null && (!Number.isInteger(maxUses) || maxUses < 1)) return [null, 'Max uses must be a whole number (or blank).'];
  const expires = b.expires_at ? new Date(`${b.expires_at}T23:59:59+08:00`) : null;
  if (expires && Number.isNaN(expires.getTime())) return [null, 'Invalid expiry date.'];
  return [{ code, description: String(b.description ?? '').trim().slice(0, 200), discount_type: b.discount_type, discount_value: b.is_free_delivery && !value ? 0 : value, min_order: min, max_uses: maxUses, is_active: b.is_active === undefined ? true : Boolean(b.is_active), is_free_delivery: Boolean(b.is_free_delivery), expires_at: expires, claimed_validity_days: days }, null];
}

export const createPromotion = asyncHandler(async (req, res) => {
  const [data, err] = readPromo(req.body || {});
  if (err) return fail(res, err);
  if (await Promotion.exists({ code: data.code })) return fail(res, 'That code already exists.');
  const created = await Promotion.create(data);
  res.status(201).json({ success: true, message: `Promo ${data.code} created.`, promotion: created });
});
export const updatePromotion = asyncHandler(async (req, res) => {
  const [data, err] = readPromo(req.body || {});
  if (err) return fail(res, err);
  if (await Promotion.exists({ code: data.code, _id: { $ne: req.params.id } })) return fail(res, 'That code already exists.');
  // The admin's choice wins (clears an automatic switch-off) – then the Max uses rule is applied again
  let promotion = await Promotion.findByIdAndUpdate(req.params.id, { ...data, auto_inactive: false }, { new: true });
  if (!promotion) return fail(res, 'Promotion not found', 404);
  await syncFullyRedeemed({ _id: promotion._id });
  promotion = await Promotion.findById(promotion._id);
  const off = promotion.auto_inactive ? ' It stays inactive because all its Max uses are redeemed – raise Max uses to reopen it.' : '';
  res.json({ success: true, message: `Promo ${promotion.code} updated.${off}`, promotion });
});
export const deletePromotion = asyncHandler(async (req, res) => {
  const p = await Promotion.findByIdAndDelete(req.params.id);
  if (!p) return fail(res, 'Promotion not found', 404);
  await ClaimedCoupon.deleteMany({ promotion_id: p._id, used_at: null });
  res.json({ success: true, message: `Promo ${p.code} deleted.` });
});
