import Product from '../models/Product.js';
import { asyncHandler } from '../helpers/asyncHandler.js';

const escapeRegex = (s) => String(s).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

/** Sort options from Project A ProductController@index */
const SORTS = {
  price_asc: { price: 1, _id: 1 },
  price_desc: { price: -1, _id: 1 },
  newest: { created_at: -1, _id: -1 },
  name: { name: 1 },
  rating: { rating_avg: -1, rating_count: -1, _id: 1 },
  featured: { is_new: -1, is_featured: -1, is_best_seller: -1, created_at: -1, _id: 1 },
};

/**
 * GET /api/products
 * Query (all optional, ported from Project A listing): search, category, brand, filter=best_seller|available,
 * sort=featured|price_asc|price_desc|newest|name|rating, limit
 */
export const getProducts = asyncHandler(async (req, res) => {
  const { search = '', category = '', brand = '', filter = '', sort = 'featured' } = req.query;
  const q = { is_active: true };

  if (search) {
    const rx = new RegExp(escapeRegex(search), 'i');
    q.$or = [{ name: rx }, { brand: rx }, { description: rx }, { category: rx }];
    // Project A stores the last 5 searches in the session
    const recent = [search, ...(req.session.recent_searches || []).filter((s) => s !== search)].slice(0, 5);
    req.session.recent_searches = recent;
  }
  if (category) {
    if (category === 'best-sellers') q.is_best_seller = true;
    else q.category = new RegExp(`^${escapeRegex(category)}$`, 'i');
  }
  if (brand) q.brand = new RegExp(`^${escapeRegex(brand)}$`, 'i');
  if (filter === 'best_seller') q.is_best_seller = true;
  if (filter === 'available') q.stock = { $gt: 0 };

  const limit = Math.min(Math.max(parseInt(req.query.limit, 10) || 0, 0), 200);
  let query = Product.find(q).sort(SORTS[sort] || SORTS.featured);
  if (limit) query = query.limit(limit);
  const products = await query;
  res.set('X-Total-Count', String(products.length));
  res.json(products);
});

/** GET /api/products/:id  – numeric Project B id (e.g. 19) or the product slug */
export const getProductById = asyncHandler(async (req, res) => {
  const { id } = req.params;
  const product = /^\d+$/.test(id)
    ? await Product.findOne({ _id: Number(id), is_active: true })
    : await Product.findOne({ slug: id, is_active: true });
  if (!product) return res.status(404).json({ success: false, message: 'Product not found' });

  const related = await Product.find({ category: product.category, _id: { $ne: product._id }, is_active: true })
    .sort({ is_best_seller: -1, _id: 1 })
    .limit(4);
  res.json({ ...product.toJSON(), related });
});

/** GET /api/products/category/:cat – case-insensitive (cpu → CPU, gpu → GPU …) */
export const getProductsByCategory = asyncHandler(async (req, res) => {
  const cat = String(req.params.cat || '');
  const products = await Product.find({ category: new RegExp(`^${escapeRegex(cat)}$`, 'i'), is_active: true }).sort({
    _id: 1,
  });
  res.json(products);
});

/** GET /api/categories – distinct categories with product counts */
export const getCategories = asyncHandler(async (_req, res) => {
  const rows = await Product.aggregate([
    { $match: { is_active: true } },
    { $group: { _id: '$category', count: { $sum: 1 }, firstId: { $min: '$_id' } } },
    { $sort: { firstId: 1 } },
  ]);
  res.json(rows.map((r) => ({ name: r._id, slug: r._id.toLowerCase(), count: r.count })));
});

/** GET /api/brands?category=Keyboard – distinct brands with product counts (most products first). */
export const getBrands = asyncHandler(async (req, res) => {
  const match = { is_active: true, brand: { $nin: [null, ''] } };
  if (req.query.category) match.category = new RegExp(`^${escapeRegex(req.query.category)}$`, 'i');
  const rows = await Product.aggregate([
    { $match: match },
    { $group: { _id: '$brand', count: { $sum: 1 } } },
    { $sort: { count: -1, _id: 1 } },
  ]);
  res.json(rows.map((r) => ({ name: r._id, count: r.count })));
});
