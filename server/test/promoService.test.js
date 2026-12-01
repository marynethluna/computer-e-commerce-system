import { test } from 'node:test';
import assert from 'node:assert/strict';
import { hasUsesLeft, canBeClaimed, isLimited } from '../services/promoService.js';

test('max uses: blank or 0 means unlimited', () => {
  assert.equal(isLimited({ max_uses: null }), false);
  assert.equal(isLimited({ max_uses: 0 }), false);
  assert.equal(hasUsesLeft({ max_uses: null, used_count: 999 }), true);
  assert.equal(canBeClaimed({ max_uses: null }, 999), true);
});

test('max uses: redemptions stop at the limit', () => {
  assert.equal(hasUsesLeft({ max_uses: 2, used_count: 1 }), true);
  assert.equal(hasUsesLeft({ max_uses: 2, used_count: 2 }), false);
  assert.equal(hasUsesLeft({ max_uses: 1, used_count: 3 }), false); // limit lowered below usage
});

test('max uses: claims stop once every slot is held', () => {
  assert.equal(canBeClaimed({ max_uses: 1 }, 0), true);
  assert.equal(canBeClaimed({ max_uses: 1 }, 1), false);
  assert.equal(canBeClaimed({ max_uses: 3 }, 2), true);
});
