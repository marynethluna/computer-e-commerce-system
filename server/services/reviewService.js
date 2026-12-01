/**
 * Pure review rules (no DB) – unit-tested in test/reviewService.test.js.
 * Ported from JanShop product.php / add_review.php / orders.php.
 */

import { REVIEWABLE, canConfirmReceived } from './orderLifecycle.js';

/** Only completed orders (receipt confirmed by the customer, or automatically 3 days after delivery) can be rated. */
export const REVIEWABLE_STATUSES = REVIEWABLE;
export const isReviewable = (status) => REVIEWABLE_STATUSES.includes(String(status || '').toLowerCase());
export const FINAL_STATUSES = ['completed', 'cancelled'];

/** “Order received” is available once the order is out for delivery / ready for pick-up, or was delivered. */
export const canMarkReceived = (status, method = 'delivery') => canConfirmReceived({ status: String(status || '').toLowerCase(), delivery_method: method });

const sameId = (a, b) => String(a) === String(b);

/**
 * JanShop: SELECT id FROM orders WHERE user_id=? AND product_id=? AND status IN ('Delivered','Completed')
 *          (here: status 'completed' only – see REVIEWABLE)
 *          AND id NOT IN (SELECT order_id FROM reviews) LIMIT 1
 * Here `reviews` are the user's existing reviews ({order_id, product_id}).
 * Returns the first eligible order, or null.
 */
export function pickReviewableOrder(orders = [], reviews = [], productId) {
  const pid = Number(productId);
  return (
    orders.find(
      (o) =>
        isReviewable(o.status) &&
        (o.items || []).some((it) => Number(it.product_id) === pid) &&
        !reviews.some((r) => sameId(r.order_id, o._id ?? o.id) && Number(r.product_id) === pid)
    ) || null
  );
}

/**
 * What the product page should tell the viewer:
 *   login        → guest
 *   eligible     → show the review form
 *   reviewed     → already reviewed every completed order containing it
 *   not_received → bought it, but the order isn't marked as received yet
 *   not_purchased
 */
export function reviewEligibility({ isLoggedIn, orders = [], reviews = [], productId }) {
  if (!isLoggedIn) return 'login';
  if (pickReviewableOrder(orders, reviews, productId)) return 'eligible';
  const pid = Number(productId);
  const withProduct = orders.filter((o) => (o.items || []).some((it) => Number(it.product_id) === pid));
  if (withProduct.length === 0) return 'not_purchased';
  if (withProduct.some((o) => isReviewable(o.status))) return 'reviewed';
  return withProduct.every((o) => String(o.status).toLowerCase() === 'cancelled') ? 'not_purchased' : 'not_received';
}

/** Validate the submitted form (JanShop: rating select 1–5 + required textarea; up to 3 photos). */
export function validateReview({ rating, review } = {}) {
  const r = Number(rating);
  const text = String(review ?? '').trim();
  if (!Number.isInteger(r) || r < 1 || r > 5) return { ok: false, message: 'Please choose a rating from 1 to 5 stars.' };
  if (text.length < 3) return { ok: false, message: 'Please write a short review (at least 3 characters).' };
  if (text.length > 1000) return { ok: false, message: 'Reviews can be up to 1,000 characters.' };
  return { ok: true, rating: r, review: text };
}

/** JanShop product.php: AVG(rating) rounded to 1 decimal + COUNT(*), plus a 5→1 star breakdown. */
export function summarize(reviews = []) {
  const breakdown = { 5: 0, 4: 0, 3: 0, 2: 0, 1: 0 };
  let sum = 0;
  for (const r of reviews) {
    const n = Math.min(5, Math.max(1, Math.round(Number(r.rating) || 0)));
    breakdown[n] += 1;
    sum += n;
  }
  const count = reviews.length;
  return { average: count ? Math.round((sum / count) * 10) / 10 : 0, count, breakdown };
}

/** "Maryneth Santos" → "Maryneth S." (public display name stored with the review). */
export function displayName(first = '', last = '') {
  const f = String(first || '').trim();
  const l = String(last || '').trim();
  if (!f && !l) return 'Verified buyer';
  return l ? `${f} ${l[0].toUpperCase()}.`.trim() : f;
}
