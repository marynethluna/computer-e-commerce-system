/** Port of Project A Admin\ProductController + PromotionController. */
import mongoose from 'mongoose';
import Product, { syncFromVariants, variantLabel } from '../../models/Product.js';
import StockMovement from '../../models/StockMovement.js';
import { reservedMap, recordAdjustment, adjustStock, StockError } from '../../services/inventoryService.js';
import { adminActor } from '../../services/orderService.js';
import Promotion from '../../models/Promotion.js';
import ClaimedCoupon from '../../models/ClaimedCoupon.js';
import { heldSlots, isLimited } from '../../services/promoService.js';
import { asyncHandler } from '../../helpers/asyncHandler.js';
import { saveDataUrl, removeUpload } from '../../helpers/uploads.js';
import { LOW_STOCK } from './dashboardController.js';

const fail = (res, message, status = 422) => res.status(status).json({ success: false, message });
export const CATEGORIES = ['Monitor', 'GPU', 'CPU', 'RAM', 'Keyboard', 'Mouse', 'Headset'];
const slugify = (s) => String(s).toLowerCase().normalize('NFKD').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 80);

/* ───────────── Products ───────────── */
export const listProducts = asyncHandler(async (req, res) => {
  const { search = '', category = '', stock = '', status = '' } = req.query;
  const q = {};
  if (search) q.$or = [{ name: new RegExp(String(search).replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'i') }, { brand: new RegExp(String(search).replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'i') }];
  if (category) q.category = category;
  if (status === 'active') q.is_active = true;
  if (status === 'inactive') q.is_active = false;
  if (stock === 'out') q.stock = 0;
  if (stock === 'low') q.stock = { $gt: 0, $lte: LOW_STOCK };
  if (stock === 'available') q.stock = { $gt: LOW_STOCK };
  const [docs, all, reserved] = await Promise.all([Product.find(q).sort({ _id: 1 }), Product.find().select('stock is_active').lean(), reservedMap()]);
  // on hand = `stock` (already excludes reserved units); reserved = held by orders waiting for confirmation
  const rows = docs.map((d) => {
    const p = d.toJSON();
    const r = reserved.get(p.id) || { total: 0, bySku: {} };
    p.reserved = r.total;
    if (p.variants) p.variants = p.variants.map((v) => ({ ...v, reserved: r.bySku[v.sku] || 0 }));
    return p;
  });
  res.json({
    stats: {
      total: all.length,
      available: all.filter((p) => p.stock > LOW_STOCK).length,
      lowStock: all.filter((p) => p.stock > 0 && p.stock <= LOW_STOCK).length,
      outOfStock: all.filter((p) => p.stock <= 0).length,
      active: all.filter((p) => p.is_active).length,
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

const SKU_RX = /^[A-Z0-9][A-Z0-9-]{1,39}$/;
/**
 * Variations arrive as [{ sku, attributes: [{name, value}], price, stock, image?, is_active }]. Every variation
 * must use the same option names (e.g. Capacity + Colour), combinations and SKUs must be unique.
 */
async function readVariants(raw, existing) {
  if (raw === undefined || raw === null) return [undefined, null];
  if (!Array.isArray(raw)) return [null, 'Variations must be a list.'];
  if (raw.length > 50) return [null, 'Please keep it to 50 variations or fewer.'];
  const out = [];
  let names = null;
  for (const [i, v] of raw.entries()) {
    const n = `Variation ${i + 1}`;
    const sku = String(v?.sku ?? '').trim().toUpperCase();
    if (!SKU_RX.test(sku)) return [null, `${n}: SKU must be 2–40 letters, digits or dashes.`];
    const attributes = [].concat(v?.attributes || []).map((a) => ({ name: String(a?.name ?? '').trim(), value: String(a?.value ?? '').trim() })).filter((a) => a.name || a.value);
    if (!attributes.length || attributes.length > 5) return [null, `${n} (${sku}): add 1–5 options such as Capacity: 1TB or Colour: Black.`];
    const bad = attributes.find((a) => !a.name || !a.value || a.name.length > 30 || a.value.length > 60);
    if (bad) return [null, `${n} (${sku}): every option needs a name (≤ 30 characters) and a value (≤ 60).`];
    const key = attributes.map((a) => a.name.toLowerCase()).join('|');
    if (new Set(attributes.map((a) => a.name.toLowerCase())).size !== attributes.length) return [null, `${n} (${sku}): an option name is repeated.`];
    if (names === null) names = key;
    else if (names !== key) return [null, `${n} (${sku}): all variations must use the same options in the same order (${out[0].attributes.map((a) => a.name).join(', ')}).`];
    const price = Number(v?.price), stock = Number(v?.stock);
    if (!Number.isFinite(price) || price <= 0 || price > 1_000_000) return [null, `${n} (${sku}): price must be a positive amount.`];
    if (!Number.isInteger(stock) || stock < 0 || stock > 100000) return [null, `${n} (${sku}): stock must be a whole number (0 or more).`];
    if (out.some((o) => o.sku === sku)) return [null, `SKU ${sku} is used twice.`];
    const combo = attributes.map((a) => a.value.toLowerCase()).join('|');
    if (out.some((o) => o.attributes.map((a) => a.value.toLowerCase()).join('|') === combo)) return [null, `Two variations have the same options (${attributes.map((a) => a.value).join(' · ')}).`];
    const prev = existing?.variants?.find((x) => x.sku === sku);
    let image = prev?.image || '';
    if (typeof v?.image === 'string' && v.image.startsWith('data:')) image = { upload: v.image };
    else if (v?.image === '' || v?.image === null) image = '';
    out.push({ sku, attributes, price: Math.round(price * 100) / 100, stock, image, is_active: v?.is_active === undefined ? true : Boolean(v.is_active) });
  }
  // SKUs are unique across the whole catalogue (also enforced by a unique index)
  const clash = await Product.findOne({ _id: { $ne: existing?._id ?? -1 }, $or: [{ 'variants.sku': { $in: out.map((v) => v.sku) } }, { sku: { $in: out.map((v) => v.sku) } }] }, { name: 1, sku: 1, variants: 1 }).lean();
  if (clash) {
    const s = out.find((v) => v.sku === clash.sku || clash.variants?.some((x) => x.sku === v.sku))?.sku;
    return [null, `SKU ${s} is already used by ${clash.name}.`];
  }
  return [out, null];
}

async function readProduct(b, existing) {
  const name = String(b.name ?? '').trim(), brand = String(b.brand ?? '').trim(), description = String(b.description ?? '').trim();
  const [variants, varErr] = await readVariants(b.variants, existing);
  if (varErr) return [null, varErr];
  const withVariants = variants ? variants.length > 0 : Boolean(existing?.variants?.length);
  const price = withVariants ? 1 : Number(b.price), stock = withVariants ? 0 : Number(b.stock);
  const sku = String(b.sku ?? existing?.sku ?? '').trim().toUpperCase();
  if (sku && !SKU_RX.test(sku)) return [null, 'Product SKU must be 2–40 letters, digits or dashes.'];
  if (sku && (await Product.exists({ _id: { $ne: existing?._id ?? -1 }, $or: [{ sku }, { 'variants.sku': sku }] }))) return [null, `SKU ${sku} is already used by another product.`];
  if (name.length < 3 || name.length > 100) return [null, 'Product name must be 3–100 characters.'];
  if (!brand || brand.length > 50) return [null, 'Please enter the brand.'];
  if (!CATEGORIES.includes(b.category)) return [null, 'Please choose a category.'];
  if (!Number.isFinite(price) || price <= 0 || price > 1_000_000) return [null, 'Price must be a positive amount.'];
  if (!Number.isInteger(stock) || stock < 0 || stock > 100000) return [null, 'Stock quantity must be a whole number (0 or more).'];
  if (description.length > 3000) return [null, 'Description is too long.'];
  if (!existing && !b.image) return [null, 'Please upload a product image.'];
  const [specs, specErr] = readSpecs(b.specs);
  if (specErr) return [null, specErr];
  const priceStock = withVariants ? {} : { price, stock };
  return [{ name, brand, category: b.category, description, sku, ...(variants ? { variants } : {}), ...(specs ? { specs } : {}), ...priceStock, is_best_seller: Boolean(b.is_best_seller), is_new: Boolean(b.is_new), is_featured: Boolean(b.is_featured), is_active: b.is_active === undefined ? true : Boolean(b.is_active) }, null];
}

export const createProduct = asyncHandler(async (req, res) => {
  const [data, err] = await readProduct(req.body || {}, null);
  if (err) return fail(res, err);
  const last = await Product.findOne().sort({ _id: -1 }).select('_id').lean();
  const id = (last?._id || 0) + 1;
  const image = await saveDataUrl(req.body.image, 'products');
  await uploadVariantImages(data.variants);
  const actor = await adminActor(req);
  let product;
  await mongoose.connection.transaction(async (session) => {
    product = new Product({ _id: id, ...data, image, slug: `${slugify(data.name)}-${id}` });
    syncFromVariants(product);
    await product.save({ session });
    // opening balance in the stock ledger
    const rows = product.variants.length ? product.variants.map((v) => ({ sku: v.sku, label: variantLabel(v), delta: v.stock, balance: v.stock, type: 'initial', note: 'Opening stock' })) : [{ sku: '', delta: product.stock, balance: product.stock, type: 'initial', note: 'Opening stock' }];
    await recordAdjustment(product, rows, actor, session);
  });
  res.status(201).json({ success: true, message: `${product.name} added.`, product });
});

export const updateProduct = asyncHandler(async (req, res) => {
  const product = await Product.findById(Number(req.params.id));
  if (!product) return fail(res, 'Product not found', 404);
  const [data, err] = await readProduct(req.body || {}, product);
  if (err) return fail(res, err);
  if (req.body.image) {
    const url = await saveDataUrl(req.body.image, 'products');
    await removeUpload(product.image);
    product.image = url;
  }
  if (data.name !== product.name) product.slug = `${slugify(data.name)}-${product._id}`;
  await uploadVariantImages(data.variants);
  const actor = await adminActor(req);
  const note = String(req.body.stock_note ?? '').trim().slice(0, 200) || 'Stock edited in the product form';
  let saved;
  try {
    // Re-read inside the transaction: stock deltas are computed against the CURRENT values, and a concurrent
    // checkout touching the same product makes one side retry instead of silently overwriting the other.
    await mongoose.connection.transaction(async (session) => {
      const cur = await Product.findById(product._id).session(session);
      if (data.variants) {
        const reserved = (await reservedMap([cur._id])).get(cur._id)?.bySku || {};
        const removed = cur.variants.filter((v) => !data.variants.some((n) => n.sku === v.sku) && reserved[v.sku]);
        if (removed.length) throw new StockError(`${removed[0].sku} has ${reserved[removed[0].sku]} unit(s) reserved by open orders – deactivate it instead of deleting it.`);
      }
      const before = cur.variants.length ? new Map(cur.variants.map((v) => [v.sku, v.stock])) : new Map([['', cur.stock]]);
      Object.assign(cur, data, { image: product.image, slug: product.slug });
      syncFromVariants(cur);
      await cur.save({ session });
      const after = cur.variants.length ? cur.variants.map((v) => ({ sku: v.sku, label: variantLabel(v), stock: v.stock })) : [{ sku: '', label: '', stock: cur.stock }];
      const changes = after.map((a) => ({ sku: a.sku, label: a.label, delta: a.stock - (before.get(a.sku) ?? 0), balance: a.stock, type: before.has(a.sku) ? 'adjustment' : 'initial', note: before.has(a.sku) ? note : 'New variation – opening stock' }));
      for (const [sku, qty] of before) if (sku && !after.some((a) => a.sku === sku) && qty) changes.push({ sku, label: 'removed', delta: -qty, balance: 0, type: 'adjustment', note: 'Variation removed' });
      await recordAdjustment(cur, changes, actor, session);
      saved = cur;
    });
  } catch (e) {
    if (e instanceof StockError) return fail(res, e.message, 409);
    if (e?.code === 11000) return fail(res, 'One of the SKUs is already used by another product.', 409);
    throw e;
  }
  res.json({ success: true, message: `${saved.name} updated.`, product: saved });
});

async function uploadVariantImages(variants) {
  for (const v of variants || []) if (v.image && typeof v.image === 'object') v.image = await saveDataUrl(v.image.upload, 'products');
}

/** GET /api/admin/products/:id/stock – stock ledger (latest first) + reserved units */
export const stockHistory = asyncHandler(async (req, res) => {
  const id = Number(req.params.id);
  const product = await Product.findById(id).lean();
  if (!product) return fail(res, 'Product not found', 404);
  const [rows, reserved] = await Promise.all([StockMovement.find({ product_id: id }).sort({ at: -1, _id: -1 }).limit(300).lean(), reservedMap([id])]);
  res.json({ product: { id, name: product.name, stock: product.stock, variants: (product.variants || []).map((v) => ({ sku: v.sku, label: variantLabel(v), stock: v.stock, is_active: v.is_active })) }, reserved: reserved.get(id) || { total: 0, bySku: {} }, movements: rows.map((m) => ({ ...m, id: m._id })) });
});

/** POST /api/admin/products/:id/stock { sku?, quantity (+ restock / − write-off), note } – atomic, logged */
export const adjustProductStock = asyncHandler(async (req, res) => {
  const b = req.body || {};
  const product = await Product.findById(Number(req.params.id)).lean();
  if (!product) return fail(res, 'Product not found', 404);
  const qty = Number(b.quantity);
  if (!Number.isInteger(qty) || qty === 0 || Math.abs(qty) > 100000) return fail(res, 'Enter a whole number of units to add (or a negative number to remove).');
  const note = String(b.note ?? '').trim().slice(0, 200);
  if (note.length < 3) return fail(res, 'Add a short note (e.g. "Supplier delivery DR-1043" or "Damaged unit").');
  const sku = String(b.sku ?? '').trim().toUpperCase();
  if (product.variants?.length && !product.variants.some((v) => v.sku === sku)) return fail(res, 'Choose the variation to adjust.');
  if (!product.variants?.length && sku) return fail(res, 'This product has no variations.');
  const actor = await adminActor(req);
  let balance;
  try {
    await mongoose.connection.transaction(async (session) => {
      balance = await adjustStock(product, sku, qty, session, actor, note);
    });
  } catch (e) {
    if (e instanceof StockError) return fail(res, e.message, 409);
    throw e;
  }
  res.json({ success: true, message: `${qty > 0 ? 'Added' : 'Removed'} ${Math.abs(qty)} unit(s) – ${balance} available to sell.`, product: await Product.findById(product._id) });
});

export const toggleProduct = asyncHandler(async (req, res) => {
  const product = await Product.findById(Number(req.params.id));
  if (!product) return fail(res, 'Product not found', 404);
  product.is_active = !product.is_active;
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
  res.status(201).json({ success: true, message: `Promo ${data.code} created.`, promotion: await Promotion.create(data) });
});
export const updatePromotion = asyncHandler(async (req, res) => {
  const [data, err] = readPromo(req.body || {});
  if (err) return fail(res, err);
  if (await Promotion.exists({ code: data.code, _id: { $ne: req.params.id } })) return fail(res, 'That code already exists.');
  const promotion = await Promotion.findByIdAndUpdate(req.params.id, data, { new: true });
  if (!promotion) return fail(res, 'Promotion not found', 404);
  res.json({ success: true, message: `Promo ${promotion.code} updated.`, promotion });
});
export const deletePromotion = asyncHandler(async (req, res) => {
  const p = await Promotion.findByIdAndDelete(req.params.id);
  if (!p) return fail(res, 'Promotion not found', 404);
  await ClaimedCoupon.deleteMany({ promotion_id: p._id, used_at: null });
  res.json({ success: true, message: `Promo ${p.code} deleted.` });
});
