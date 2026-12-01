import { test } from 'node:test';
import assert from 'node:assert/strict';
import Product, { syncFromVariants, variantLabel, findVariant } from '../models/Product.js';
import { lineKey, parseKey } from '../services/cartService.js';

const variants = [
  { sku: 'HX-RAM-32-BK', attributes: [{ name: 'Capacity', value: '32GB' }, { name: 'Colour', value: 'Black' }], price: 8499, stock: 8, is_active: true },
  { sku: 'HX-RAM-64-BK', attributes: [{ name: 'Capacity', value: '64GB' }, { name: 'Colour', value: 'Black' }], price: 15999, stock: 4, is_active: true },
  { sku: 'HX-RAM-16-BK', attributes: [{ name: 'Capacity', value: '16GB' }, { name: 'Colour', value: 'Black' }], price: 3999, stock: 9, is_active: false },
];

test('parent price = lowest ACTIVE variation, parent stock = sum of variations', () => {
  const d = syncFromVariants({ price: 1, stock: 0, variants: structuredClone(variants) });
  assert.equal(d.price, 8499);
  assert.equal(d.stock, 21);
});

test('variation label and lookup (SKU is case-insensitive)', () => {
  assert.equal(variantLabel(variants[0]), '32GB · Black');
  assert.equal(findVariant({ variants }, 'hx-ram-64-bk').price, 15999);
  assert.equal(findVariant({ variants }, 'NOPE'), undefined);
});

test('product JSON exposes options, price range and per-variation labels', () => {
  const p = new Product({ _id: 9001, name: 'Test RAM', price: 1, image: 'ram.png', category: 'RAM', variants: structuredClone(variants) });
  syncFromVariants(p);
  const j = p.toJSON();
  assert.equal(j.has_variants, true);
  assert.equal(j.price_min, 8499);
  assert.equal(j.price_max, 15999);
  assert.deepEqual(j.options.map((o) => o.name), ['Capacity', 'Colour']);
  assert.equal(j.variants[1].label, '64GB · Black');
});

test('cart line keys: product id, or id + variation SKU', () => {
  assert.equal(lineKey({ id: 19 }), '19');
  assert.equal(lineKey({ id: '47', sku: 'hx-kb-k2' }), '47:HX-KB-K2');
  assert.deepEqual(parseKey('47:HX-KB-K2'), { id: 47, sku: 'HX-KB-K2' });
  assert.deepEqual(parseKey('19'), { id: 19, sku: '' });
});
