import { test } from 'node:test';
import assert from 'node:assert/strict';
import { restockAdvice } from '../controllers/admin/restockController.js';
import { maskEmail, maskPhone } from '../controllers/passwordResetController.js';

test('restockAdvice: out of stock with no sales still suggests the low-stock buffer', () => {
  const a = restockAdvice({ stock: 0, incoming: 0, sold30: 0 }, 5);
  assert.equal(a.level, 'out');
  assert.equal(a.suggested, 10);
  assert.equal(a.days_left, null);
  assert.equal(a.covered, false);
});

test('restockAdvice: fast seller gets ~30 days of cover + buffer, minus stock and incoming', () => {
  const a = restockAdvice({ stock: 3, incoming: 5, sold30: 60 }, 5); // 2/day
  assert.equal(a.level, 'low');
  assert.equal(a.per_day, 2);
  assert.equal(a.days_left, 1);
  assert.equal(a.suggested, 60 + 10 - 3 - 5);
  assert.equal(a.covered, true); // 3 + 5 > 5
});

test('restockAdvice: healthy stock needs nothing', () => {
  const a = restockAdvice({ stock: 40, incoming: 0, sold30: 3 }, 5);
  assert.equal(a.level, 'ok');
  assert.equal(a.suggested, 0);
});

test('password reset masks the destination', () => {
  assert.equal(maskEmail('juan@gmail.com'), 'ju••@gmail.com');
  assert.equal(maskPhone('09171234567'), '0917•••4567');
});
