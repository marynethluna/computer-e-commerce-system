/**
 * HTTP layer for Project A's cart (CartController.php). All business rules live in
 * services/cartService.js; this file only maps Laravel routes → Express routes.
 */
import { asyncHandler } from '../helpers/asyncHandler.js';
import { mongoRepo } from '../services/mongoRepo.js';
import { buildCartIndex, addToCart, cartAjax, clearCart, countUnique } from '../services/cartService.js';

/** GET /api/cart  (Laravel: GET /cart → cart.index view data) */
export const index = asyncHandler(async (req, res) => {
  res.json(await buildCartIndex(req.session, mongoRepo));
});

/** POST /api/cart/add  (Laravel: POST /cart/add – form add, supports redirect=cart|checkout "Buy Now") */
export const add = asyncHandler(async (req, res) => {
  const input = { ...(req.query || {}), ...(req.body || {}) };
  const result = await addToCart(req.session, input, mongoRepo);
  if (!result.ok) return res.status(422).json({ success: false, message: result.error });
  const to = { checkout: '/checkout', cart: '/cart', back: null }[result.redirect];
  res.json({ success: true, message: result.success ?? 'Added to cart', redirect: to, count: result.count });
});

/** POST /api/cart-ajax  (Laravel: POST /cart-ajax – actions add|update|remove|clear|select_promo|remove_promo) */
export const ajax = asyncHandler(async (req, res) => {
  const data = { ...(req.query || {}), ...(req.body || {}) };
  res.json(await cartAjax(req.session, data, mongoRepo));
});

/** GET /api/cart/clear  (Laravel: GET /cart/clear → redirect to cart.index) */
export const clear = asyncHandler(async (req, res) => {
  await clearCart(req.session, mongoRepo);
  res.json({ success: true, redirect: '/cart' });
});

/** GET /api/cart/count – navbar badge (count of unique product ids, like the Blade layout) */
export const count = (req, res) => {
  res.json({ count: countUnique(req.session.cart || []) });
};
