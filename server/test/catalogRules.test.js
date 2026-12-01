import test from 'node:test';
import assert from 'node:assert/strict';
import { availableUnits, inStockFirst, rankSimilar, priceOf, isUpcoming, isSellable, storefront } from '../services/catalogRules.js';
import { normalizeMobile, readContact, maskContact } from '../services/stockAlertService.js';
import { readRestockDate } from '../controllers/admin/catalogController.js';

test('availableUnits: simple products and bundles', () => {
  assert.equal(availableUnits({ _id: 1, stock: 3 }), 3);
  assert.equal(availableUnits({ _id: 1, stock: -2 }), 0);
  assert.equal(availableUnits({ _id: 2, stock: 99, stock_product_id: 1, stock_multiplier: 5 }, { stock: 12 }), 2);
  assert.equal(availableUnits({ _id: 2, stock: 99, stock_product_id: 1 }, null), 0);
});

test('inStockFirst keeps the chosen order inside each group', () => {
  const list = [{ id: 1, s: 0 }, { id: 2, s: 4 }, { id: 3, s: 0 }, { id: 4, s: 1 }, { id: 5, s: 7 }];
  assert.deepEqual(inStockFirst(list, (p) => p.s).map((p) => p.id), [2, 4, 5, 1, 3]);
  assert.deepEqual(inStockFirst([], () => 0), []);
});

test('rankSimilar: in-stock only, closest price, brand bonus, never itself or discontinued', () => {
  const target = { _id: 1, brand: 'MSI', price: 40000 };
  const pool = [
    target,
    { _id: 2, brand: 'ASUS', price: 41000, stock: 3 },
    { _id: 3, brand: 'MSI', price: 44000, stock: 2 }, // 10% away − 15% brand bonus → first
    { _id: 4, brand: 'ASUS', price: 40000, stock: 0 },
    { _id: 5, brand: 'ASUS', price: 40500, stock: 5, discontinued_at: new Date() },
    { _id: 6, brand: 'Gigabyte', price: 90000, stock: 9 },
  ];
  const units = (p) => p.stock || 0;
  assert.deepEqual(rankSimilar(target, pool, units, { inStockOnly: true }).map((p) => p._id), [3, 2, 6]);
  assert.deepEqual(rankSimilar(target, pool, units, { preferStock: true, limit: 1 }).map((p) => p._id), [3]);
  assert.deepEqual(rankSimilar(target, [target, pool[3]], units, { preferStock: true }).map((p) => p._id), [4], 'out-of-stock is still a valid replacement');
  assert.equal(priceOf({ price: 8000 }), 8000);
  assert.equal(priceOf({ price: 8000, variants: [{ price: 1 }] }), 8000, 'leftover variation data is ignored');
});

test('visibility helpers', () => {
  assert.equal(isSellable({ is_active: true }), true);
  assert.equal(isSellable({ is_active: false }), false);
  assert.equal(isSellable({ is_active: true, discontinued_at: new Date() }), false);
  assert.deepEqual(storefront({ category: 'GPU' }), { category: 'GPU', is_active: true, discontinued_at: null });
  const now = new Date('2026-12-01T10:00:00');
  assert.equal(isUpcoming(new Date('2026-12-01T01:00:00'), now), true, 'today counts');
  assert.equal(isUpcoming(new Date('2026-11-30T23:00:00'), now), false);
  assert.equal(isUpcoming(null, now), false);
  assert.equal(isUpcoming('garbage', now), false);
});

test('restock alert contact validation', () => {
  assert.equal(normalizeMobile('+63 917 123 4567'), '09171234567');
  assert.equal(normalizeMobile('639171234567'), '09171234567');
  assert.equal(normalizeMobile('0917-123-4567'), '09171234567');
  assert.equal(normalizeMobile('12345'), null);
  assert.deepEqual(readContact('email', ' Juan@Example.PH '), ['juan@example.ph', null]);
  assert.equal(readContact('email', 'nope@')[0], null);
  assert.equal(readContact('fax', 'x')[1], 'Choose email or SMS.');
  assert.equal(maskContact('juan@example.ph'), 'j***@example.ph');
  assert.equal(maskContact('09171234567'), '0917***4567');
});

test('restock date parsing', () => {
  const day = (offset) => new Date(Date.now() + 8 * 3600e3 + offset * 864e5).toISOString().slice(0, 10);
  assert.deepEqual(readRestockDate(undefined), [undefined, null]);
  assert.deepEqual(readRestockDate(''), [null, null]);
  const [d, err] = readRestockDate(day(10));
  assert.equal(err, null);
  assert.equal(new Date(d.getTime() + 8 * 3600e3).toISOString().slice(0, 10), day(10), 'same calendar day in Manila');
  assert.match(readRestockDate(day(-1))[1], /past/);
  assert.match(readRestockDate('2026-02-31')[1], /valid/);
  assert.match(readRestockDate(day(1000))[1], /2 years/);
  // an unchanged, already-passed date never blocks a save – it is dropped
  const old = new Date(`${day(-3)}T12:00:00+08:00`);
  assert.deepEqual(readRestockDate(day(-3), 'x', old), [null, null]);
});
