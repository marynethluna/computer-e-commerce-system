import Product from '../models/Product.js';
import { asyncHandler } from '../helpers/asyncHandler.js';
import { storefront, shopList, alternativesFor, resolveProductPath, unitsResolver, toShopJSON } from '../services/catalogRules.js';
import { subscribe, AlertError } from '../services/stockAlertService.js';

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
 *
 * Visibility rules (services/catalogRules.js): discontinued and inactive products are never returned;
 * temporarily out-of-stock products ARE returned (still searchable) but always after every in-stock product,
 * keeping the chosen sort inside each group. `limit` is applied after that ordering.
 */
export const getProducts = asyncHandler(async (req, res) => {
  const { search = '', category = '', brand = '', filter = '', sort = 'featured' } = req.query;
  const q = storefront();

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

  const limit = Math.min(Math.max(parseInt(req.query.limit, 10) || 0, 0), 200);
  let products = await shopList(await Product.find(q).sort(SORTS[sort] || SORTS.featured));
  if (filter === 'available') products = products.filter((p) => p.in_stock);
  if (limit) products = products.slice(0, limit);
  res.set('X-Total-Count', String(products.length));
  res.json(products);
});

/**
 * GET /api/products/:id – numeric id or slug.
 *  live product      → product JSON (+ related; + `alternatives` when it is out of stock)
 *  discontinued      → { redirect: { status: 301, url, type: 'product'|'category', … } } (the page route answers a real 301)
 *  renamed (old slug)→ { redirect: { status: 301, url: current slug } }
 *  inactive/unknown  → 404
 */
export const getProductById = asyncHandler(async (req, res) => {
  const { product, redirect } = await resolveProductPath(req.params.id);
  if (redirect) {
    res.set('X-Redirect-Location', redirect.url);
    return res.json({ redirect, discontinued: redirect.reason === 'discontinued' ? { id: product._id, name: product.name } : undefined });
  }
  if (!product) return res.status(404).json({ success: false, message: 'Product not found' });

  const [json] = toShopJSON([product], await unitsResolver([product]));
  const relatedDocs = await Product.find(storefront({ category: product.category, _id: { $ne: product._id } })).sort({ is_best_seller: -1, _id: 1 });
  const related = (await shopList(relatedDocs)).slice(0, 4);
  const alternatives = json.in_stock ? [] : await alternativesFor(product, 10);
  res.json({ ...json, related, alternatives });
});

/** POST /api/products/:id/notify { channel: 'email'|'sms', contact } – "Notify me when available" */
export const notifyWhenAvailable = asyncHandler(async (req, res) => {
  // light abuse guard: 10 sign-ups per 10 minutes per browser session
  const now = Date.now();
  const hits = (req.session.notify_hits || []).filter((t) => now - t < 600_000);
  if (hits.length >= 10) return res.status(429).json({ success: false, message: 'Too many requests – please try again in a few minutes.' });
  req.session.notify_hits = [...hits, now];
  try {
    const { already, masked, alert } = await subscribe(req.params.id, req.body || {}, req.session.user_id || null);
    const what = alert.product_name;
    const how = alert.channel === 'sms' ? 'text' : 'email';
    res.status(already ? 200 : 201).json({
      success: true,
      already,
      message: already ? `You're already on the list – we'll ${how} ${masked} when ${what} is back.` : `Done! We'll ${how} ${masked} as soon as ${what} is back in stock.`,
    });
  } catch (e) {
    if (e instanceof AlertError) return res.status(e.status).json({ success: false, message: e.message });
    throw e;
  }
});

/** GET /api/products/category/:cat – case-insensitive (cpu → CPU, gpu → GPU …); in-stock first */
export const getProductsByCategory = asyncHandler(async (req, res) => {
  const cat = String(req.params.cat || '');
  const docs = await Product.find(storefront({ category: new RegExp(`^${escapeRegex(cat)}$`, 'i') })).sort({ _id: 1 });
  res.json(await shopList(docs));
});

/** GET /api/categories – distinct categories with product counts */
export const getCategories = asyncHandler(async (_req, res) => {
  const rows = await Product.aggregate([
    { $match: storefront() },
    { $group: { _id: '$category', count: { $sum: 1 }, firstId: { $min: '$_id' } } },
    { $sort: { firstId: 1 } },
  ]);
  res.json(rows.map((r) => ({ name: r._id, slug: r._id.toLowerCase(), count: r.count })));
});

/** GET /api/brands?category=Keyboard – distinct brands with product counts (most products first). */
export const getBrands = asyncHandler(async (req, res) => {
  const match = storefront({ brand: { $nin: [null, ''] } });
  if (req.query.category) match.category = new RegExp(`^${escapeRegex(req.query.category)}$`, 'i');
  const rows = await Product.aggregate([
    { $match: match },
    { $group: { _id: '$brand', count: { $sum: 1 } } },
    { $sort: { count: -1, _id: 1 } },
  ]);
  res.json(rows.map((r) => ({ name: r._id, count: r.count })));
});
