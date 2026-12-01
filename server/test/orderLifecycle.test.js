import { test } from 'node:test';
import assert from 'node:assert/strict';
import { checkTransition, customerCancelMode, purchaseTab, customerActions, returnWindow, needsRefund, awaitingPayment, migrateStatus, label } from '../services/orderLifecycle.js';
import { checkReturnAction } from '../services/returnLifecycle.js';

const base = { delivery_method: 'delivery', payment_method: 'cod', payment_status: 'cod_pending', items: [{ product_id: 1 }, { product_id: 2 }] };
const o = (status, extra = {}) => ({ ...base, status, ...extra });
const packed = { preparation: { inventory_verified_at: new Date(), packed_at: new Date() } };
const shipment = { shipment: { courier: 'J&T Express', tracking_number: 'JT123456' } };

test('happy path: pending → preparing → ready_to_ship → shipped → in_transit → out_for_delivery → delivered → completed', () => {
  assert.ok(checkTransition(o('pending'), 'preparing', 'admin').ok);
  assert.ok(checkTransition(o('preparing', packed), 'ready_to_ship', 'admin').ok);
  assert.ok(checkTransition(o('ready_to_ship', shipment), 'shipped', 'admin').ok);
  assert.ok(checkTransition(o('shipped'), 'in_transit', 'admin').ok);
  assert.ok(checkTransition(o('in_transit'), 'out_for_delivery', 'admin').ok);
  assert.ok(checkTransition(o('out_for_delivery'), 'delivered', 'admin').ok);
  assert.ok(checkTransition(o('delivered'), 'completed', 'customer').ok);
});

test('invalid jumps and duplicate confirmations are rejected', () => {
  assert.equal(checkTransition(o('pending'), 'shipped', 'admin').ok, false);
  assert.equal(checkTransition(o('preparing'), 'preparing', 'admin').ok, false); // confirm twice
  assert.equal(checkTransition(o('delivered'), 'preparing', 'admin').ok, false);
  assert.equal(checkTransition(o('cancelled'), 'preparing', 'admin').ok, false);
  assert.equal(checkTransition(o('completed'), 'cancelled', 'admin').ok, false);
  assert.equal(checkTransition(o('pending'), 'bogus', 'admin').ok, false);
});

test('guards: payment before confirm, packing before ready, tracking before shipping', () => {
  assert.equal(checkTransition(o('pending', { payment_method: 'gcash', payment_status: 'unpaid' }), 'preparing', 'admin').ok, false);
  assert.equal(checkTransition(o('pending', { payment_method: 'gcash', payment_status: 'verifying' }), 'preparing', 'admin').ok, false);
  assert.ok(checkTransition(o('pending', { payment_method: 'gcash', payment_status: 'paid' }), 'preparing', 'admin').ok);
  assert.equal(checkTransition(o('preparing'), 'ready_to_ship', 'admin').ok, false);
  assert.equal(checkTransition(o('ready_to_ship'), 'shipped', 'admin').ok, false);
  assert.equal(checkTransition(o('ready_to_ship', shipment), 'delivered', 'admin').ok, false); // must ship first
});

test('only admins fulfil; customers cannot confirm, ship or complete for others', () => {
  assert.equal(checkTransition(o('pending'), 'preparing', 'customer').ok, false);
  assert.equal(checkTransition(o('ready_to_ship', shipment), 'shipped', 'customer').ok, false);
  assert.equal(checkTransition(o('shipped'), 'in_transit', 'customer').ok, false);
  assert.equal(checkTransition(o('delivered'), 'completed', 'admin').ok, false);
  assert.ok(checkTransition(o('shipped'), 'delivered', 'customer').ok); // "Order received" while in transit
});

test('store pick-up: ready_to_ship → delivered (picked up), never shipped', () => {
  const p = (s) => o(s, { delivery_method: 'pickup', ...shipment });
  assert.equal(checkTransition(p('ready_to_ship'), 'shipped', 'admin').ok, false);
  assert.ok(checkTransition(p('ready_to_ship'), 'delivered', 'admin').ok);
  assert.equal(label('ready_to_ship', 'pickup'), 'Ready for pick-up');
  assert.equal(label('delivered', 'pickup'), 'Picked up');
});

test('cancellation rules: customer only while pending, seller before shipment, system only unpaid', () => {
  assert.ok(checkTransition(o('pending'), 'cancelled', 'customer').ok);
  assert.equal(checkTransition(o('preparing'), 'cancelled', 'customer').ok, false);
  assert.ok(checkTransition(o('ready_to_ship'), 'cancelled', 'admin').ok);
  assert.equal(checkTransition(o('shipped'), 'cancelled', 'admin').ok, false);
  assert.ok(checkTransition(o('pending', { payment_method: 'maya', payment_status: 'unpaid' }), 'cancelled', 'system').ok);
  assert.equal(checkTransition(o('pending', { payment_method: 'maya', payment_status: 'verifying' }), 'cancelled', 'system').ok, false);
  assert.equal(customerCancelMode(o('pending')), 'cancel');
  assert.equal(customerCancelMode(o('preparing')), 'request');
  assert.equal(customerCancelMode(o('preparing', { cancel_request: { status: 'pending' } })), null);
  assert.equal(customerCancelMode(o('shipped')), null);
});

test('refunds only when money was received', () => {
  assert.equal(needsRefund(o('pending')), false);
  assert.equal(needsRefund(o('pending', { payment_method: 'gcash', payment_status: 'unpaid' })), false);
  assert.ok(needsRefund(o('preparing', { payment_method: 'gcash', payment_status: 'paid' })));
  assert.ok(needsRefund(o('pending', { payment_method: 'bank_transfer', payment_status: 'verifying' })));
});

test('My Purchases tabs', () => {
  assert.equal(purchaseTab(o('pending', { payment_method: 'gcash', payment_status: 'unpaid' })), 'to_pay');
  assert.ok(awaitingPayment(o('pending', { payment_method: 'gcash', payment_status: 'verifying' })));
  assert.equal(purchaseTab(o('pending')), 'to_ship'); // COD awaiting the seller
  assert.equal(purchaseTab(o('ready_to_ship')), 'to_ship');
  assert.equal(purchaseTab(o('ready_to_ship', { delivery_method: 'pickup' })), 'to_receive');
  assert.equal(purchaseTab(o('out_for_delivery')), 'to_receive');
  assert.equal(purchaseTab(o('delivered'), [1]), 'to_review');
  assert.equal(purchaseTab(o('completed'), [1, 2]), 'completed');
  assert.equal(purchaseTab(o('cancelled')), 'cancelled');
});

test('return window counts from delivery', () => {
  const now = new Date('2026-11-20T00:00:00Z');
  assert.ok(returnWindow(o('completed', { delivered_at: new Date('2026-11-15T00:00:00Z') }), 7, now).eligible);
  assert.equal(returnWindow(o('completed', { delivered_at: new Date('2026-11-01T00:00:00Z') }), 7, now).eligible, false);
  assert.equal(returnWindow(o('shipped'), 7, now).eligible, false);
  const a = customerActions(o('delivered', { delivered_at: now }), { reviewedIds: [], now });
  assert.deepEqual([a.tab, a.review, a.return, a.receive, a.pay], ['to_review', true, true, true, false]);
});

test('legacy statuses migrate', () => {
  assert.equal(migrateStatus('active'), 'pending');
  assert.equal(migrateStatus('ready', 'delivery'), 'out_for_delivery');
  assert.equal(migrateStatus('ready', 'pickup'), 'ready_to_ship');
});

test('return requests: review → approve (return) → ship → receive → refund → complete', () => {
  const r = { status: 'submitted', request_type: 'refund', require_return: true };
  assert.equal(checkReturnAction(r, 'approve', 'admin').to, 'awaiting_shipment');
  assert.equal(checkReturnAction({ ...r, status: 'awaiting_shipment' }, 'ship', 'customer').to, 'in_transit');
  assert.equal(checkReturnAction({ ...r, status: 'awaiting_shipment' }, 'ship', 'admin').ok, false);
  assert.equal(checkReturnAction({ ...r, status: 'in_transit' }, 'receive', 'admin').to, 'returned');
  assert.equal(checkReturnAction({ ...r, status: 'approved' }, 'refund_start', 'admin').ok, false); // item not back yet
  assert.equal(checkReturnAction({ ...r, status: 'returned' }, 'refund_start', 'admin').to, 'refund_processing');
  assert.equal(checkReturnAction({ ...r, status: 'refund_processing' }, 'refund_complete', 'admin').to, 'refunded');
  assert.equal(checkReturnAction({ ...r, status: 'returned' }, 'complete', 'admin').ok, false); // refund first
  assert.equal(checkReturnAction({ ...r, status: 'refunded' }, 'complete', 'admin').to, 'completed');
  assert.equal(checkReturnAction({ ...r, status: 'rejected' }, 'approve', 'admin').ok, false);
  assert.equal(checkReturnAction({ ...r, status: 'under_review' }, 'respond', 'customer').ok, false); // no info requested
  assert.ok(checkReturnAction({ ...r, status: 'under_review', info_request: { message: 'Photo of serial please' } }, 'respond', 'customer').ok);
  assert.equal(checkReturnAction({ status: 'submitted', request_type: 'refund', require_return: false }, 'approve', 'admin').to, 'approved');
  assert.equal(checkReturnAction({ status: 'approved', request_type: 'replacement', require_return: false }, 'complete', 'admin').to, 'completed');
});
