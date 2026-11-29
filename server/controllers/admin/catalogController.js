/** Port of Project A Admin\ProductController + PromotionController. */
import Product from '../../models/Product.js';
import Promotion from '../../models/Promotion.js';
import ClaimedCoupon from '../../models/ClaimedCoupon.js';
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
  const [rows, all] = await Promise.all([Product.find(q).sort({ _id: 1 }), Product.find().select('stock is_active').lean()]);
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
  return [{ name, brand, category: b.category, description, ...(specs ? { specs } : {}), price, stock, is_best_seller: Boolean(b.is_best_seller), is_new: Boolean(b.is_new), is_featured: Boolean(b.is_featured), is_active: b.is_active === undefined ? true : Boolean(b.is_active) }, null];
}

export const createProduct = asyncHandler(async (req, res) => {
  const [data, err] = await readProduct(req.body || {}, null);
  if (err) return fail(res, err);
  const last = await Product.findOne().sort({ _id: -1 }).select('_id').lean();
  const id = (last?._id || 0) + 1;
  const image = await saveDataUrl(req.body.image, 'products');
  const product = await Product.create({ _id: id, ...data, image, slug: `${slugify(data.name)}-${id}` });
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
  Object.assign(product, data);
  await product.save();
  res.json({ success: true, message: `${product.name} updated.`, product });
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
  res.json(rows.map((p) => ({ ...p.toJSON(), claimed: map[String(p._id)]?.claimed || 0, used: map[String(p._id)]?.used || 0 })));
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
