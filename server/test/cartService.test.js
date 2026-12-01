import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { createMemoryRepo } from './memoryRepo.js';
import { buildCartIndex, addToCart, cartAjax, clearCart, mergeGuestCart, purchasableUnits, numberFormat, normalizeCart } from '../services/cartService.js';

const products = JSON.parse(fs.readFileSync(new URL('../data/janshop_products.json', import.meta.url)));
const promos = [
  { _id: 'p1', code: 'GEAR10', discount_type: 'percentage', discount_value: 10, is_free_delivery: false },
  { _id: 'p2', code: 'SAVE500', discount_type: 'fixed', discount_value: 500, is_free_delivery: false },
  { _id: 'p3', code: 'FREESHIP', discount_type: 'fixed', discount_value: 0, is_free_delivery: true },
];
const repoFor = (opts) => createMemoryRepo(products, { promos, ...opts });

test('janshop data: 30 products incl. RTX 5090 / RX 9070 XT / Ryzen 9 9950X3D / Core Ultra 9 285K', () => {
  assert.equal(products.length, 30);
  const names = products.map((p) => p.name);
  for (const n of ['NVIDIA GeForce RTX 5090', 'AMD Radeon RX 9070 XT', 'AMD Ryzen 9 9950X3D', 'Intel Core Ultra 9 285K']) assert.ok(names.includes(n), n);
});

test('ajax add: appends {id, qty}, increments existing, returns unique count', async () => {
  const s = {}; const repo = repoFor();
  assert.deepEqual(await cartAjax(s, { action: 'add', id: 19, qty: 1 }, repo), { success: true, message: 'Added to cart', count: 1 });
  await cartAjax(s, { action: 'add', id: 19, qty: 2 }, repo);
  const r = await cartAjax(s, { action: 'add', id: 25 }, repo);
  assert.equal(r.count, 2);
  assert.deepEqual(s.cart, [{ id: 19, qty: 3 }, { id: 25, qty: 1 }]);
});

test('ajax add: caps at purchasable units (stock) – RTX 5090 stock 5', async () => {
  const s = {}; const repo = repoFor();
  await cartAjax(s, { action: 'add', id: 19, qty: 99 }, repo);
  assert.deepEqual(s.cart, [{ id: 19, qty: 5 }]);
  await cartAjax(s, { action: 'add', id: 19, qty: 1 }, repo);
  assert.equal(s.cart[0].qty, 5);
});

test('ajax add: unknown / out-of-stock products', async () => {
  const repo = createMemoryRepo([...products.slice(0, 1), { ...products[1], id: 999, stock: 0 }]);
  assert.deepEqual(await cartAjax({}, { action: 'add', id: 12345 }, repo), { success: false, message: 'Product not available' });
  assert.deepEqual(await cartAjax({}, { action: 'add', id: 999 }, repo), { success: false, message: 'Product is out of stock' });
});

test('purchasableUnits honours stock_product_id and stock_multiplier', async () => {
  const repo = createMemoryRepo([{ id: 1, stock: 12 }, { id: 2, stock: 100, stock_product_id: 1, stock_multiplier: 5 }]);
  assert.equal(await purchasableUnits(await repo.findProduct(2), repo), 2); // min(100,12)=12 → intdiv(12,5)=2
});

test('ajax update: clamps to [1, purchasable], line_total uses PHP number_format', async () => {
  const s = { cart: [{ id: 25, qty: 1 }] }; const repo = repoFor();
  assert.deepEqual(await cartAjax(s, { action: 'update', id: 25, qty: 3 }, repo), { success: true, qty: 3, available: 10, limited: false, line_total: '131,997.00' });
  assert.deepEqual(await cartAjax(s, { action: 'update', id: 25, qty: 0 }, repo), { success: true, qty: 1, available: 10, limited: false, line_total: '43,999.00' });
  const over = await cartAjax(s, { action: 'update', id: 25, qty: 500 }, repo);
  assert.equal(over.qty, 10);
  assert.equal(over.limited, true); // the client tells the customer only 10 are available
  assert.equal(numberFormat(149999), '149,999.00');
});

test('ajax remove also drops the id from selected_cart; clear wipes promo + selection', async () => {
  const s = { cart: [{ id: 19, qty: 1 }, { id: 25, qty: 1 }], selected_cart: [19, 25], applied_promo: 'GEAR10' }; const repo = repoFor();
  await cartAjax(s, { action: 'remove', id: 19 }, repo);
  assert.deepEqual(s.cart, [{ id: 25, qty: 1 }]);
  assert.deepEqual(s.selected_cart, [25]);
  await cartAjax(s, { action: 'clear' }, repo);
  assert.deepEqual(s.cart, []);
  assert.equal(s.selected_cart, undefined);
  assert.equal(s.applied_promo, undefined);
});

test('index: totals only count SELECTED items; ₱50 delivery when ≥1 selected', async () => {
  const s = { cart: [{ id: 19, qty: 1 }, { id: 25, qty: 2 }] }; const repo = repoFor();
  let r = await buildCartIndex(s, repo);
  assert.equal(r.selectedCount, 0); assert.equal(r.selectedSubtotal, 0); assert.equal(r.deliveryFee, 0); assert.equal(r.total, 0);
  s.selected_cart = [25];
  r = await buildCartIndex(s, repo);
  assert.equal(r.selectedSubtotal, 87998); assert.equal(r.deliveryFee, 50); assert.equal(r.total, 88048); assert.equal(r.allSelected, false);
});

test('index: empty cart forgets applied_promo + selected_cart', async () => {
  const s = { cart: [], applied_promo: 'X', selected_cart: [1] };
  const r = await buildCartIndex(s, repoFor());
  assert.deepEqual(r.cartItems, []); assert.equal(s.applied_promo, undefined); assert.equal(s.selected_cart, undefined);
});

test('index: Paragon Village default address → free delivery; promos (percentage / fixed / free delivery)', async () => {
  const claims = promos.map((p) => ({ user_id: 'u1', code: p.code }));
  const repo = repoFor({ claims, addresses: { u1: 'Blk 1 Paragon Village', u2: 'Makati' } });
  const base = { cart: [{ id: 26, qty: 1 }], selected_cart: [26] };
  let r = await buildCartIndex({ ...base, user_id: 'u1' }, repo);
  assert.equal(r.isFreeDeliveryZone, true); assert.equal(r.deliveryFee, 0); assert.equal(r.claimedCoupons.length, 3);

  const s = { ...base, user_id: 'u2' };
  assert.deepEqual(await cartAjax(s, { action: 'select_promo', promo_code: 'GEAR10' }, repo), { success: false, message: 'Invalid, unclaimed, expired, or already used coupon' });
  const s1 = { ...base, user_id: 'u1' };
  const sel = await cartAjax(s1, { action: 'select_promo', promo_code: 'GEAR10' }, repo);
  assert.equal(sel.success, true); assert.equal(s1.applied_promo, 'GEAR10');
  repo.getDefaultAddress = async () => 'Makati';
  r = await buildCartIndex(s1, repo);
  assert.equal(r.discount, 3999.9); assert.equal(r.deliveryFee, 50); assert.ok(Math.abs(r.total - (39999 + 50 - 3999.9)) < 1e-6);
  s1.applied_promo = 'FREESHIP';
  r = await buildCartIndex(s1, repo);
  assert.equal(r.deliveryFee, 0); assert.equal(r.total, 39999);
  await cartAjax(s1, { action: 'remove_promo' }, repo);
  assert.equal(s1.applied_promo, undefined);
});

test('index: guest with applied promo → promo silently forgotten', async () => {
  const s = { cart: [{ id: 26, qty: 1 }], selected_cart: [26], applied_promo: 'GEAR10' };
  const r = await buildCartIndex(s, repoFor());
  assert.equal(r.promo, null); assert.equal(s.applied_promo, undefined);
});

test('form add with redirect=checkout (Buy Now) sets selected_cart = [id]', async () => {
  const s = { cart: [{ id: 19, qty: 1 }], selected_cart: [19] };
  const r = await addToCart(s, { id: '25', qty: '2', redirect: 'checkout' }, repoFor());
  assert.equal(r.redirect, 'checkout'); assert.deepEqual(s.selected_cart, [25]); assert.deepEqual(s.cart, [{ id: 19, qty: 1 }, { id: 25, qty: 2 }]);
});

test('logged-in mutations sync to DB; login merges guest cart into DB cart', async () => {
  const repo = repoFor();
  const s = { user_id: 'u9' };
  await cartAjax(s, { action: 'add', id: 31, qty: 2 }, repo);
  assert.deepEqual(repo.dbCarts.get('u9'), [{ id: 31, qty: 2 }]);
  const guest = { cart: [{ id: 31, qty: 1 }, { id: 37, qty: 1 }] };
  await mergeGuestCart(guest, 'u9', guest.cart, repo);
  assert.deepEqual(guest.cart, [{ id: 31, qty: 3 }, { id: 37, qty: 1 }]);
  assert.deepEqual(repo.dbCarts.get('u9'), guest.cart);
  await clearCart(guest, repo); // clear without user_id does not touch DB
  assert.equal(repo.dbCarts.get('u9').length, 2);
});

test('invalid action', async () => {
  assert.deepEqual(await cartAjax({}, { action: 'nope' }, repoFor()), { success: false, message: 'Invalid action' });
});

/* ───────── Carts saved while product variations existed ───────── */
test('old variation lines are folded into one line per product', async () => {
  const repo = repoFor();
  const s = { cart: [{ id: 19, sku: 'OLD-A', qty: 1 }, { id: 19, sku: 'OLD-B', qty: 2 }, { id: 25, qty: 1 }], selected_cart: ['19:OLD-A', '25'] };
  const page = await buildCartIndex(s, repo);
  assert.deepEqual(page.cartItems.map((c) => [c.id, c.key, c.qty, c.selected]), [[19, '19', 3, true], [25, '25', 1, true]]);
  assert.equal(page.cartItems.some((c) => 'sku' in c || 'variation' in c), false);
  await cartAjax(s, { action: 'add', id: 19, sku: 'IGNORED', qty: 1 }, repo);
  assert.deepEqual(s.cart, [{ id: 19, qty: 4 }, { id: 25, qty: 1 }]);
  await cartAjax(s, { action: 'remove', key: '19:OLD-A' }, repo);
  assert.deepEqual(s.cart, [{ id: 25, qty: 1 }]);
  assert.deepEqual(s.selected_cart, ['25']);
});

test('normalizeCart merges duplicate products and drops sku', () => {
  assert.deepEqual(normalizeCart([{ id: '47', sku: 'A', qty: 1 }, { id: 47, sku: 'B', qty: 2 }, { id: 0, qty: 1 }, null]), [{ id: 47, qty: 3 }]);
  assert.deepEqual(normalizeCart(undefined), []);
});
