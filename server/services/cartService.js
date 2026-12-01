/**
 * cartService.js
 * ---------------------------------------------------------------------------------------------
 * 1:1 port of Project A (luntiang-hapag-laravel)
 *   - app/Http/Controllers/CartController.php  (index, add, addAjax, clear, purchasableUnits)
 *   - app/Helpers/CartHelper.php               (syncToDb hook)
 *
 * The functions are framework-agnostic: they receive a `session` object (express-session's
 * `req.session` in production) and a `repo` (data-access object, Mongoose in production) so the
 * logic can be unit-tested without a database.
 *
 * Session keys are IDENTICAL to the Laravel session keys:
 *   session.cart          → [{ id: <int product id>, qty: <int>, sku?: '<VARIANT SKU>' }, ...]
 *   session.selected_cart → [<line key>, ...]   (items ticked for checkout)
 *
 * HEXORA extension – product variations: a cart line is identified by its LINE KEY, `"<id>"` for products
 * without variations (identical to Project A's int id) or `"<id>:<SKU>"` for a chosen variation, so two
 * variations of the same product are separate lines. Stock limits use the variation's own stock.
 *   session.applied_promo → '<PROMO CODE>'
 *   session.user_id       → logged-in customer id (absent for guests)
 * ---------------------------------------------------------------------------------------------
 */
import { settings } from '../config/settings.js';

/* ----------------------------------- PHP helpers ----------------------------------- */

/** PHP (int) cast. */
export const toInt = (v) => {
  if (typeof v === 'number') return Number.isFinite(v) ? Math.trunc(v) : 0;
  if (typeof v === 'boolean') return v ? 1 : 0;
  const n = parseInt(String(v ?? '').trim(), 10);
  return Number.isFinite(n) ? n : 0;
};

/** PHP number_format($n, 2) → "1,234.50" */
export const numberFormat = (n) =>
  Number(n || 0).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });

/** $request->session()->forget([...]) */
const forget = (session, keys) => {
  for (const k of [].concat(keys)) delete session[k];
};

const getCart = (session) => (Array.isArray(session.cart) ? session.cart : []);

/** Line key: "19" (no variation) or "47:K2-BRN-RGB". */
export const lineKey = (item) => (item?.sku ? `${toInt(item.id)}:${String(item.sku).toUpperCase()}` : String(toInt(item?.id)));
/** "47:K2-BRN-RGB" → { id: 47, sku: 'K2-BRN-RGB' } */
export const parseKey = (key) => {
  const [id, ...rest] = String(key ?? '').split(':');
  return { id: toInt(id), sku: rest.join(':').trim().toUpperCase() };
};
const sameKey = (a, b) => String(a) === String(b);
const variantOf = (product, sku) => (product?.variants || []).find((v) => v.sku === sku);
const hasVariants = (product) => (product?.variants || []).length > 0;
const variantText = (v) => (v?.attributes || []).map((a) => a.value).filter(Boolean).join(' · ');
const imgUrl = (img) => (String(img || '').startsWith('/uploads/') ? img : `/images/products/${img}`);

/**
 * Which variation the customer asked for: validates that a product with variations got a valid, active SKU.
 * Returns { variant } or { error }.
 */
function pickVariant(product, sku) {
  if (!hasVariants(product)) return { variant: null };
  if (!sku) return { error: 'Please choose an option (e.g. capacity, switch or colour) before adding this product to your cart.' };
  const v = variantOf(product, sku);
  if (!v || !v.is_active) return { error: 'The selected option is no longer available.' };
  return { variant: v };
}

/** count(array_unique(array_column($cart, 'id'))) – the navbar badge number in Project A. */
export const countUnique = (cart) => new Set((cart || []).map((i) => toInt(i.id))).size;

/** CartHelper::countTotal() */
export const countTotal = (cart) => (cart || []).reduce((s, i) => s + toInt(i.qty), 0);

/** if ($request->session()->has('user_id')) CartHelper::syncToDb(user_id); */
async function syncIfLoggedIn(session, repo) {
  if (session.user_id) await repo.syncToDb(session.user_id, getCart(session));
}

const promoPayload = (promo) =>
  promo
    ? {
        code: promo.code,
        discount_type: promo.discount_type,
        discount_value: Number(promo.discount_value),
        is_free_delivery: Boolean(promo.is_free_delivery),
      }
    : null;

/* ------------------------------ CartController::purchasableUnits ------------------------------ */

/**
 * Max units of a product that may sit in the cart.
 * Project A: plants_available, optionally capped by a source product, divided by a bundle multiplier.
 * MERN:      Project B `stock` takes the place of `plants_available`.
 */
export async function purchasableUnits(product, repo, sku = '') {
  if (hasVariants(product)) {
    const v = variantOf(product, String(sku || '').toUpperCase());
    return v && v.is_active ? Math.max(0, toInt(v.stock)) : 0;
  }
  let available = toInt(product.stock);
  if (product.stock_product_id) {
    const source = await repo.findProduct(product.stock_product_id);
    if (source) available = Math.min(available, toInt(source.stock));
  }
  const multiplier = Math.max(1, toInt(product.stock_multiplier ?? 1));
  return multiplier > 1 ? Math.floor(Math.max(0, available) / multiplier) : Math.max(0, available);
}

/* ------------------------------------ CartController::index ------------------------------------ */

export async function buildCartIndex(session, repo) {
  const cart = getCart(session);
  const selectedKeys = [].concat(session.selected_cart ?? []).map(String);
  const appliedPromo = session.applied_promo;
  const isLoggedIn = Boolean(session.user_id);

  if (cart.length === 0) {
    forget(session, ['applied_promo', 'selected_cart']);
    return {
      cartItems: [],
      selectedSubtotal: 0,
      deliveryFee: 0,
      discount: 0,
      total: 0,
      isFreeDeliveryZone: false,
      isLoggedIn,
      promo: null,
      claimedCoupons: [],
      selectedCount: 0,
      allSelected: false,
      baseDeliveryFee: settings.deliveryFee,
    };
  }

  const products = await repo.findProductsByIds(cart.map((i) => toInt(i.id)));

  const cartItems = [];
  let selectedSubtotal = 0;
  for (const item of cart) {
    const prod = products.get(toInt(item.id));
    if (!prod) continue;
    const qty = toInt(item.qty);
    const key = lineKey(item);
    // variation lines use the variation's own price, stock and photo
    const variant = item.sku ? variantOf(prod, String(item.sku).toUpperCase()) : null;
    const unavailable = prod.is_active === false || (item.sku ? !variant || !variant.is_active : hasVariants(prod));
    const price = Number(variant ? variant.price : prod.price);
    const stock = unavailable ? 0 : toInt(variant ? variant.stock : prod.stock);
    const line = price * qty;
    const isSelected = !unavailable && selectedKeys.includes(key);
    cartItems.push({
      id: toInt(prod._id ?? prod.id),
      key,
      sku: variant?.sku || '',
      variation: variantText(variant),
      attributes: variant?.attributes || [],
      name: prod.name,
      slug: prod.slug,
      image: variant?.image || prod.image,
      image_url: imgUrl(variant?.image || prod.image),
      category: prod.category,
      stock,
      unavailable,
      price,
      qty,
      line_total: line,
      selected: isSelected,
    });
    if (isSelected) selectedSubtotal += line;
  }

  const selectedCount = cartItems.filter((c) => c.selected).length;
  const allSelected = selectedCount > 0 && selectedCount === cartItems.length;

  // Free-delivery zone: customer's DEFAULT address contains "Paragon Village" (configurable).
  let isFreeDeliveryZone = false;
  const userId = session.user_id;
  if (userId) {
    const addr = await repo.getDefaultAddress(userId);
    if (addr && addr.toLowerCase().includes(settings.freeDeliveryKeyword.toLowerCase())) isFreeDeliveryZone = true;
  }

  let deliveryFee = isFreeDeliveryZone ? 0 : selectedCount > 0 ? settings.deliveryFee : 0;
  let discount = 0;
  let promo = null;
  if (appliedPromo) {
    promo = await repo.validClaimedPromo(userId, appliedPromo);
    if (promo) {
      if (promo.is_free_delivery) deliveryFee = 0;
      discount =
        promo.discount_type === 'percentage'
          ? selectedSubtotal * (Number(promo.discount_value) / 100)
          : Number(promo.discount_value);
    } else {
      forget(session, 'applied_promo');
    }
  }

  const total = Math.max(0, selectedSubtotal + deliveryFee - discount);
  const claimedCoupons = userId ? await repo.listClaimedCoupons(userId) : [];

  return {
    cartItems,
    selectedSubtotal,
    deliveryFee,
    discount,
    total,
    isFreeDeliveryZone,
    isLoggedIn,
    promo: promoPayload(promo),
    claimedCoupons: claimedCoupons.map((c) => ({
      id: String(c._id ?? c.id),
      code: c.code,
      description: c.description,
      discount_type: c.discount_type,
      discount_value: Number(c.discount_value),
      is_free_delivery: Boolean(c.is_free_delivery),
    })),
    selectedCount,
    allSelected,
    baseDeliveryFee: settings.deliveryFee, // the "50" hard-coded in Project A's cart recalc() JS
  };
}

/* ------------------------------------- CartController::add ------------------------------------- */

/**
 * Non-AJAX add (form POST /cart/add). Returns what the Laravel redirect would do:
 *   { ok:false, error }                      → redirect()->back()->with('error', …)
 *   { ok:true, redirect:'checkout' }         → Buy Now (selected_cart = [id]) → checkout
 *   { ok:true, redirect:'cart'|'back', success:'Added to cart' }
 */
export async function addToCart(session, input, repo) {
  const productId = toInt(input.id);
  const qty = Math.max(1, toInt(input.qty ?? 1));
  const product = await repo.findActiveProduct(productId);
  if (!product) return { ok: false, error: 'Product not available.' };
  const { variant, error } = pickVariant(product, String(input.sku || '').toUpperCase());
  if (error) return { ok: false, error };

  const maxPurchasable = await purchasableUnits(product, repo, variant?.sku);
  if (maxPurchasable <= 0) return { ok: false, error: variant ? `${variantText(variant)} is out of stock.` : 'Product is out of stock.' };

  const key = lineKey({ id: productId, sku: variant?.sku });
  const cart = [...getCart(session)];
  let found = false;
  for (const item of cart) {
    if (sameKey(lineKey(item), key)) {
      item.qty = Math.min(toInt(item.qty) + qty, maxPurchasable);
      found = true;
      break;
    }
  }
  if (!found) cart.push(variant ? { id: productId, sku: variant.sku, qty: Math.min(qty, maxPurchasable) } : { id: productId, qty: Math.min(qty, maxPurchasable) });
  session.cart = cart;

  if (input.redirect === 'checkout') session.selected_cart = [variant ? key : productId];

  await syncIfLoggedIn(session, repo);

  if (input.redirect === 'checkout') return { ok: true, redirect: 'checkout', count: countUnique(cart) };
  if (input.redirect === 'cart') return { ok: true, redirect: 'cart', success: 'Added to cart', count: countUnique(cart) };
  return { ok: true, redirect: 'back', success: 'Added to cart', count: countUnique(cart) };
}

/* ----------------------------------- CartController::addAjax ----------------------------------- */

export async function cartAjax(session, data = {}, repo) {
  const action = data.action;
  // lines are addressed by `key` ("19" or "47:SKU"); `id` (+ `sku`) is still accepted (Project A clients)
  const parsed = data.key !== undefined ? parseKey(data.key) : { id: toInt(data.id ?? 0), sku: String(data.sku || '').toUpperCase() };
  const productId = parsed.id;
  const key = lineKey({ id: productId, sku: parsed.sku });
  const qty = toInt(data.qty ?? 1);
  const promoCode = data.promo_code ?? null;
  let cart = [...getCart(session)];

  switch (action) {
    case 'add': {
      const product = await repo.findActiveProduct(productId);
      if (!product) return { success: false, message: 'Product not available' };
      const { variant, error } = pickVariant(product, parsed.sku);
      if (error) return { success: false, message: error };
      const maxPurchasable = await purchasableUnits(product, repo, variant?.sku);
      if (maxPurchasable <= 0) return { success: false, message: variant ? `${variantText(variant)} is out of stock` : 'Product is out of stock' };
      let found = false;
      for (const item of cart) {
        if (sameKey(lineKey(item), key)) {
          item.qty = Math.min(toInt(item.qty) + Math.max(1, qty), maxPurchasable);
          found = true;
          break;
        }
      }
      if (!found) cart.push(variant ? { id: productId, sku: variant.sku, qty: Math.min(Math.max(1, qty), maxPurchasable) } : { id: productId, qty: Math.min(Math.max(1, qty), maxPurchasable) });
      session.cart = cart;
      await syncIfLoggedIn(session, repo);
      return { success: true, message: 'Added to cart', count: countUnique(cart) };
    }

    case 'update': {
      const product = await repo.findProduct(productId);
      if (!product) return { success: false, message: 'Product not found' };
      const available = await purchasableUnits(product, repo, parsed.sku);
      const newQty = Math.min(Math.max(1, qty), Math.max(1, available));
      for (const item of cart) {
        if (sameKey(lineKey(item), key)) {
          item.qty = newQty;
          break;
        }
      }
      session.cart = cart;
      await syncIfLoggedIn(session, repo);
      const unit = Number(variantOf(product, parsed.sku)?.price ?? product.price);
      return { success: true, qty: newQty, available, limited: qty > available, line_total: numberFormat(unit * newQty) };
    }

    case 'remove': {
      cart = cart.filter((i) => !sameKey(lineKey(i), key));
      const selected = [].concat(session.selected_cart ?? []).filter((k) => !sameKey(k, key));
      session.cart = cart;
      session.selected_cart = selected;
      await syncIfLoggedIn(session, repo);
      return { success: true };
    }

    case 'clear': {
      session.cart = [];
      forget(session, ['selected_cart', 'applied_promo']);
      await syncIfLoggedIn(session, repo);
      return { success: true };
    }

    case 'select_promo': {
      const promo = await repo.validClaimedPromo(session.user_id, promoCode);
      if (!promo) return { success: false, message: 'Invalid, unclaimed, expired, or already used coupon' };
      session.applied_promo = promo.code;
      return { success: true, promo: promoPayload(promo) };
    }

    case 'remove_promo': {
      forget(session, 'applied_promo');
      return { success: true };
    }

    default:
      return { success: false, message: 'Invalid action' };
  }
}

/* ------------------------------------ CartController::clear ------------------------------------ */

export async function clearCart(session, repo) {
  session.cart = [];
  forget(session, ['selected_cart', 'applied_promo']);
  await syncIfLoggedIn(session, repo);
}

/* ------------------------------------ CartHelper::mergeGuestCart ------------------------------------ */

/**
 * On login: load the customer's saved DB cart, add the guest session cart on top
 * (quantities summed for duplicates), store in session, and sync back to the DB.
 */
export async function mergeGuestCart(session, userId, guestCart, repo) {
  const existing = await repo.loadFromDb(userId); // CartHelper::loadFromDb
  for (const g of guestCart || []) {
    const match = existing.find((e) => sameKey(lineKey(e), lineKey(g)));
    if (match) match.qty = toInt(match.qty) + toInt(g.qty);
    else existing.push(g.sku ? { id: toInt(g.id), sku: String(g.sku).toUpperCase(), qty: toInt(g.qty) } : { id: toInt(g.id), qty: toInt(g.qty) });
  }
  session.cart = existing;
  await repo.syncToDb(userId, existing);
  return existing;
}
