/**
 * Storefront visibility & availability rules – one place for every listing, search, product page and cart check.
 *
 *  Temporarily out of stock  → still published, indexed and searchable; URL stays live; always sorted AFTER every
 *                              in-stock item (stable: the chosen sort order is kept inside each group).
 *  Discontinued              → unpublished from collections, search, home, brands/category counts and the cart;
 *                              its URL answers 301 → closest active replacement (chain-followed) or parent category.
 *  Inactive (is_active=false) → hidden draft; its URL is a plain 404 (no redirect).
 *
 * The pure helpers (no DB) are unit-tested in test/catalogRules.test.js.
 */
import Product from '../models/Product.js';

/** Mongo filter for anything a shopper may see. `discontinued_at: null` also matches documents without the field. */
export const storefront = (extra = {}) => ({ ...extra, is_active: true, discontinued_at: null });
export const isSellable = (p) => Boolean(p) && p.is_active !== false && !p.discontinued_at;

const idOf = (p) => p?._id ?? p?.id;

/**
 * Units a customer can buy right now (PURE).
 *  bundle (stock_product_id) → floor(source stock / multiplier) · else stock
 */
export function availableUnits(p, source = null) {
  if (!p) return 0;
  if (p.stock_product_id && p.stock_product_id !== idOf(p)) {
    return source ? Math.floor(Math.max(0, Number(source.stock) || 0) / Math.max(1, Number(p.stock_multiplier) || 1)) : 0;
  }
  return Math.max(0, Number(p.stock) || 0);
}

/** Stable partition: every in-stock item first, then the out-of-stock ones, each group keeping its order (PURE). */
export function inStockFirst(list, unitsOf) {
  const inStock = [];
  const out = [];
  for (const p of list) (unitsOf(p) > 0 ? inStock : out).push(p);
  return inStock.concat(out);
}

/** Product price (PURE). */
export function priceOf(p) {
  return Number(p?.price) || 0;
}

/**
 * "Closest" candidates for `target` (PURE): same category is the caller's job; here we rank by
 * price distance (relative), a small same-brand bonus and a best-seller tie-breaker.
 *  opts.inStockOnly  – drop candidates without stock (alternatives carousel)
 *  opts.preferStock  – keep them but rank in-stock first (replacement suggestion)
 */
export function rankSimilar(target, candidates, unitsOf, { limit = 10, inStockOnly = false, preferStock = false } = {}) {
  const base = Math.max(priceOf(target), 1);
  const brand = String(target?.brand || '').toLowerCase();
  return candidates
    .filter((c) => idOf(c) !== idOf(target) && isSellable(c) && (!inStockOnly || unitsOf(c) > 0))
    .map((c) => {
      let score = Math.abs(priceOf(c) - base) / base;
      if (brand && String(c.brand || '').toLowerCase() === brand) score -= 0.15;
      if (c.is_best_seller) score -= 0.03;
      if (preferStock && unitsOf(c) <= 0) score += 10;
      return { c, score };
    })
    .sort((a, b) => a.score - b.score || idOf(a.c) - idOf(b.c))
    .slice(0, limit)
    .map((x) => x.c);
}

/** True when `d` is today or later – past restock dates are never promised to shoppers (PURE). */
export function isUpcoming(d, now = new Date()) {
  if (!d) return false;
  const t = new Date(d);
  if (Number.isNaN(t.getTime())) return false;
  const startOfToday = new Date(now);
  startOfToday.setHours(0, 0, 0, 0);
  return t.getTime() >= startOfToday.getTime();
}

export const categoryUrl = (category) => `/category/${String(category || '').toLowerCase()}`;
export const productUrl = (p) => `/product/${p.slug || idOf(p)}`;

/* ───────────── DB helpers ───────────── */

/** Bundle sources (stock_product_id) for a list, as a resolver p → units. */
export async function unitsResolver(products) {
  const ids = [...new Set(products.map((p) => p.stock_product_id).filter((id, i) => id && id !== idOf(products[i])))];
  const sources = ids.length ? new Map((await Product.find({ _id: { $in: ids } }, { stock: 1 }).lean()).map((s) => [s._id, s])) : new Map();
  return (p) => availableUnits(p, sources.get(p.stock_product_id));
}

/** Product docs → JSON with the TRUE availability (bundle-aware) in available_stock / in_stock. */
export function toShopJSON(docs, unitsOf) {
  return docs.map((d) => {
    const j = typeof d.toJSON === 'function' ? d.toJSON() : d;
    const units = unitsOf(d);
    // a past restock date is stale – never show it to shoppers
    return { ...j, restock_date: isUpcoming(j.restock_date) ? j.restock_date : null, available_stock: units, in_stock: units > 0 };
  });
}

/** Sort a storefront result set in-stock first and serialise it. */
export async function shopList(docs, limit = 0) {
  const unitsOf = await unitsResolver(docs);
  const ordered = inStockFirst(docs, unitsOf);
  return toShopJSON(limit ? ordered.slice(0, limit) : ordered, unitsOf);
}

/** "Similar in-stock alternatives" for an out-of-stock product page (same category, closest first). */
export async function alternativesFor(product, limit = 10) {
  const pool = await Product.find(storefront({ category: product.category, _id: { $ne: idOf(product) } }));
  const unitsOf = await unitsResolver(pool);
  return toShopJSON(rankSimilar(product, pool, unitsOf, { limit, inStockOnly: true }), unitsOf);
}

/** Closest active product to replace a discontinued one (same category; in-stock preferred). */
export async function suggestReplacement(product) {
  const pool = await Product.find(storefront({ category: product.category, _id: { $ne: idOf(product) } }));
  const unitsOf = await unitsResolver(pool);
  return rankSimilar(product, pool, unitsOf, { limit: 1, preferStock: true })[0] || null;
}

/**
 * Where a discontinued product's URL should 301 to. Follows replacement chains (A → B → C when B was also
 * discontinued) with loop protection; falls back to the parent category.
 */
export async function redirectFor(product) {
  const seen = new Set([idOf(product)]);
  let cur = product;
  for (let hop = 0; hop < 6 && cur.replacement_product_id && !seen.has(cur.replacement_product_id); hop += 1) {
    seen.add(cur.replacement_product_id);
    const next = await Product.findById(cur.replacement_product_id, { slug: 1, name: 1, category: 1, is_active: 1, discontinued_at: 1, replacement_product_id: 1 }).lean();
    if (!next || next.is_active === false) break;
    if (!next.discontinued_at) return { status: 301, type: 'product', url: productUrl(next), product_id: next._id, name: next.name, reason: 'discontinued' };
    cur = next;
  }
  return { status: 301, type: 'category', url: categoryUrl(product.category), category: product.category, reason: 'discontinued' };
}

/**
 * Resolve a /product/:slug request. → { product } for a live page, { redirect } for a 301, or {} for 404.
 * Handles numeric ids, current slugs, renamed products (previous_slugs) and discontinued products.
 */
export async function resolveProductPath(idOrSlug) {
  const key = String(idOrSlug || '');
  let product = /^\d+$/.test(key) ? await Product.findOne({ _id: Number(key), is_active: true }) : await Product.findOne({ slug: key, is_active: true });
  if (!product && !/^\d+$/.test(key)) {
    const renamed = await Product.findOne({ previous_slugs: key, is_active: true });
    if (renamed) {
      if (renamed.discontinued_at) return { product: renamed, redirect: await redirectFor(renamed) };
      return { product: renamed, redirect: { status: 301, type: 'product', url: productUrl(renamed), product_id: renamed._id, name: renamed.name, reason: 'renamed' } };
    }
  }
  if (!product) return {};
  if (product.discontinued_at) return { product, redirect: await redirectFor(product) };
  return { product };
}
