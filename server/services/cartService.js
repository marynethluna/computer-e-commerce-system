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
 *   session.cart          → [{ id: <int product id>, qty: <int> }, ...]
 *   session.selected_cart → [<line key>, ...]   (items ticked for checkout; the key is the product id as a string)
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

/**
 * The session cart, one line per product. Carts saved before product variations were removed may still hold
 * `sku` lines ("47:SKU") – those are folded into one line per product (quantities added up).
 */
export function normalizeCart(cart) {
  const byId = new Map();
  for (const item of Array.isArray(cart) ? cart : []) {
    const id = toInt(item?.id);
    if (!id) continue;
    const line = byId.get(id);
    if (line) line.qty += toInt(item.qty);
    else byId.set(id, { id, qty: toInt(item.qty) });
  }
  return [...byId.values()];
}
const getCart = (session) => normalizeCart(session.cart);

/** Line key: the product id as a string ("19"). Old "47:SKU" keys resolve to "47". */
export const lineKey = (item) => String(toInt(item?.id));
export const parseKey = (key) => ({ id: toInt(String(key ?? '').split(':')[0]) });
const sameKey = (a, b) => String(a) === String(b);
const imgUrl = (img) => (String(img || '').startsWith('/uploads/') ? img : `/images/products/${img}`);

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
export async function purchasableUnits(product, repo) {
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
  const selectedKeys = [].concat(session.selected_cart ?? []).map((k) => String(parseKey(k).id));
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
    const unavailable = prod.is_active === false || Boolean(prod.discontinued_at);
    const price = Number(prod.price);
    const stock = unavailable ? 0 : toInt(prod.stock);
    const line = price * qty;
    const isSelected = !unavailable && selectedKeys.includes(key);
    cartItems.push({
      id: toInt(prod._id ?? prod.id),
      key,
      name: prod.name,
      slug: prod.slug,
      image: prod.image,
      image_url: imgUrl(prod.image),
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

  const maxPurchasable = await purchasableUnits(product, repo);
  if (maxPurchasable <= 0) return { ok: false, error: 'Product is out of stock.' };

  const key = lineKey({ id: productId });
  const cart = [...getCart(session)];
  let found = false;
  for (const item of cart) {
    if (sameKey(lineKey(item), key)) {
      item.qty = Math.min(toInt(item.qty) + qty, maxPurchasable);
      found = true;
      break;
    }
  }
  if (!found) cart.push({ id: productId, qty: Math.min(qty, maxPurchasable) });
  session.cart = cart;

  if (input.redirect === 'checkout') session.selected_cart = [productId];

  await syncIfLoggedIn(session, repo);

  if (input.redirect === 'checkout') return { ok: true, redirect: 'checkout', count: countUnique(cart) };
  if (input.redirect === 'cart') return { ok: true, redirect: 'cart', success: 'Added to cart', count: countUnique(cart) };
  return { ok: true, redirect: 'back', success: 'Added to cart', count: countUnique(cart) };
}

/* ----------------------------------- CartController::addAjax ----------------------------------- */

export async function cartAjax(session, data = {}, repo) {
  const action = data.action;
  // lines are addressed by `key` ("19") or `id` (Project A clients)
  const productId = data.key !== undefined ? parseKey(data.key).id : toInt(data.id ?? 0);
  const key = lineKey({ id: productId });
  const qty = toInt(data.qty ?? 1);
  const promoCode = data.promo_code ?? null;
  let cart = [...getCart(session)];

  switch (action) {
    case 'add': {
      const product = await repo.findActiveProduct(productId);
      if (!product) return { success: false, message: 'Product not available' };
      const maxPurchasable = await purchasableUnits(product, repo);
      if (maxPurchasable <= 0) return { success: false, message: 'Product is out of stock' };
      let found = false;
      for (const item of cart) {
        if (sameKey(lineKey(item), key)) {
          item.qty = Math.min(toInt(item.qty) + Math.max(1, qty), maxPurchasable);
          found = true;
          break;
        }
      }
      if (!found) cart.push({ id: productId, qty: Math.min(Math.max(1, qty), maxPurchasable) });
      session.cart = cart;
      await syncIfLoggedIn(session, repo);
      return { success: true, message: 'Added to cart', count: countUnique(cart) };
    }

    case 'update': {
      const product = await repo.findProduct(productId);
      if (!product) return { success: false, message: 'Product not found' };
      const available = await purchasableUnits(product, repo);
      const newQty = Math.min(Math.max(1, qty), Math.max(1, available));
      for (const item of cart) {
        if (sameKey(lineKey(item), key)) {
          item.qty = newQty;
          break;
        }
      }
      session.cart = cart;
      await syncIfLoggedIn(session, repo);
      const unit = Number(product.price);
      return { success: true, qty: newQty, available, limited: qty > available, line_total: numberFormat(unit * newQty) };
    }

    case 'remove': {
      cart = cart.filter((i) => !sameKey(lineKey(i), key));
      const selected = [].concat(session.selected_cart ?? []).filter((k) => !sameKey(parseKey(k).id, key));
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
/**
 * Signed-in customers: the saved cart (cart_items) is the source of truth, so every tab of the same customer sees the
 * same cart – each tab has its own session (per-tab logins), but they all re-read the customer's cart from the DB.
 */
export async function refreshCartFromDb(session, repo) {
  if (!session?.user_id) return;
  const cart = normalizeCart(await repo.loadFromDb(session.user_id));
  if (JSON.stringify(cart) !== JSON.stringify(normalizeCart(session.cart))) session.cart = cart; // only write when it changed
  if (Array.isArray(session.selected_cart)) {
    const ids = new Set(cart.map((i) => String(i.id)));
    const selected = session.selected_cart.filter((k) => ids.has(String(parseKey(k).id)));
    if (selected.length !== session.selected_cart.length) session.selected_cart = selected;
  }
}

export async function mergeGuestCart(session, userId, guestCart, repo) {
  const existing = normalizeCart(await repo.loadFromDb(userId)); // CartHelper::loadFromDb
  for (const g of normalizeCart(guestCart)) {
    const match = existing.find((e) => sameKey(lineKey(e), lineKey(g)));
    if (match) match.qty = toInt(match.qty) + toInt(g.qty);
    else existing.push({ id: g.id, qty: g.qty });
  }
  session.cart = existing;
  await repo.syncToDb(userId, existing);
  return existing;
}
