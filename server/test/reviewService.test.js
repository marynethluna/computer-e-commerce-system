import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  pickReviewableOrder,
  reviewEligibility,
  validateReview,
  summarize,
  displayName,
  canMarkReceived,
} from '../services/reviewService.js';

const order = (id, status, ids) => ({ _id: id, status, items: ids.map((product_id) => ({ product_id })) });

test('only COMPLETED orders containing the product are reviewable (JanShop add_review.php)', () => {
  const orders = [order('o1', 'active', [43]), order('o2', 'completed', [51]), order('o3', 'completed', [43, 51])];
  assert.equal(pickReviewableOrder(orders, [], 43)?._id, 'o3');
  assert.equal(pickReviewableOrder(orders, [], 99), null);
});

test('one review per (order, product); a second completed order unlocks another review', () => {
  const orders = [order('o1', 'completed', [43]), order('o2', 'completed', [43])];
  assert.equal(pickReviewableOrder(orders, [{ order_id: 'o1', product_id: 43 }], 43)?._id, 'o2');
  assert.equal(
    pickReviewableOrder(orders, [{ order_id: 'o1', product_id: 43 }, { order_id: 'o2', product_id: 43 }], 43),
    null
  );
});

test('reviewing one item of an order does not block the other items', () => {
  const orders = [order('o1', 'completed', [43, 51])];
  assert.equal(pickReviewableOrder(orders, [{ order_id: 'o1', product_id: 43 }], 51)?._id, 'o1');
});

test('eligibility states drive the product page message', () => {
  assert.equal(reviewEligibility({ isLoggedIn: false, productId: 43 }), 'login');
  assert.equal(reviewEligibility({ isLoggedIn: true, orders: [], productId: 43 }), 'not_purchased');
  assert.equal(reviewEligibility({ isLoggedIn: true, orders: [order('o1', 'active', [43])], productId: 43 }), 'not_received');
  assert.equal(reviewEligibility({ isLoggedIn: true, orders: [order('o1', 'cancelled', [43])], productId: 43 }), 'not_purchased');
  assert.equal(reviewEligibility({ isLoggedIn: true, orders: [order('o1', 'completed', [43])], productId: 43 }), 'eligible');
  assert.equal(
    reviewEligibility({ isLoggedIn: true, orders: [order('o1', 'completed', [43])], reviews: [{ order_id: 'o1', product_id: 43 }], productId: 43 }),
    'reviewed'
  );
});

test('validateReview: rating 1–5 integer and non-trivial text', () => {
  assert.equal(validateReview({ rating: 0, review: 'Great keyboard' }).ok, false);
  assert.equal(validateReview({ rating: 6, review: 'Great keyboard' }).ok, false);
  assert.equal(validateReview({ rating: 4.5, review: 'Great keyboard' }).ok, false);
  assert.equal(validateReview({ rating: 5, review: '  ' }).ok, false);
  assert.equal(validateReview({ rating: 5, review: 'x'.repeat(1001) }).ok, false);
  assert.deepEqual(validateReview({ rating: '4', review: '  Solid build  ' }), { ok: true, rating: 4, review: 'Solid build' });
});

test('summarize: AVG rounded to 1 decimal, count and breakdown', () => {
  assert.deepEqual(summarize([]), { average: 0, count: 0, breakdown: { 5: 0, 4: 0, 3: 0, 2: 0, 1: 0 } });
  const s = summarize([{ rating: 5 }, { rating: 4 }, { rating: 4 }]);
  assert.equal(s.average, 4.3);
  assert.equal(s.count, 3);
  assert.deepEqual(s.breakdown, { 5: 1, 4: 2, 3: 0, 2: 0, 1: 0 });
});

test('displayName and canMarkReceived', () => {
  assert.equal(displayName('Maryneth', 'santos'), 'Maryneth S.');
  assert.equal(displayName('', ''), 'Verified buyer');
  assert.equal(canMarkReceived('active'), false);
  assert.equal(canMarkReceived('preparing'), false);
  assert.equal(canMarkReceived('ready'), true);
  assert.equal(canMarkReceived('Delivered'), true);
  assert.equal(canMarkReceived('completed'), false);
  assert.equal(canMarkReceived('Cancelled'), false);
});
