import { test } from 'node:test';
import assert from 'node:assert/strict';
import { checkRefundAction, REFUND_ACTIONS } from '../services/refundService.js';
import { needsRefund, awaitingPayment, customerActions, PAYMENT_STATUSES } from '../services/orderLifecycle.js';

const R = (status, extra = {}) => ({ status, source: 'cancellation', ...extra });

test('refund workflow: requested → under_review → approved → processing → completed', () => {
  assert.deepEqual(checkRefundAction(R('requested'), 'review'), { ok: true, to: 'under_review' });
  assert.deepEqual(checkRefundAction(R('under_review'), 'approve'), { ok: true, to: 'approved' });
  assert.deepEqual(checkRefundAction(R('approved'), 'process'), { ok: true, to: 'processing' });
  assert.deepEqual(checkRefundAction(R('processing'), 'complete', { reference: 'gc-778812' }), { ok: true, to: 'completed' });
});

test('refund workflow: invalid jumps and duplicates are refused', () => {
  assert.equal(checkRefundAction(R('approved'), 'complete', { reference: 'GC-1234' }).ok, false); // must be processing
  assert.equal(checkRefundAction(R('requested'), 'process').ok, false);
  assert.match(checkRefundAction(R('completed'), 'complete', { reference: 'GC-1234' }).message, /already completed/);
  assert.equal(checkRefundAction(R('rejected'), 'approve').ok, false);
  assert.equal(checkRefundAction(R('processing'), 'nope').ok, false);
});

test('refund workflow: rejection and failure need a reason, completion a reference', () => {
  assert.match(checkRefundAction(R('under_review'), 'reject', { reason: 'no' }).message, /reason is required/);
  assert.equal(checkRefundAction(R('under_review'), 'reject', { reason: 'Outside the policy' }).ok, true);
  assert.match(checkRefundAction(R('processing'), 'fail').message, /why the refund failed/);
  assert.match(checkRefundAction(R('processing'), 'complete', { reference: 'x' }).message, /reference/);
  // a failed refund can be retried
  assert.deepEqual(checkRefundAction(R('failed'), 'process'), { ok: true, to: 'processing' });
  // return refunds follow the return request
  assert.match(checkRefundAction(R('approved', { source: 'return' }), 'reject', { reason: 'Outside the policy' }).message, /reject the return/);
});

test('every refund action targets a valid status', () => {
  for (const a of Object.values(REFUND_ACTIONS)) assert.ok(['under_review', 'approved', 'rejected', 'processing', 'completed', 'failed'].includes(a.to));
});

test('payment statuses: failed / partially refunded exist, refund_pending is gone', () => {
  assert.ok(PAYMENT_STATUSES.includes('failed') && PAYMENT_STATUSES.includes('partially_refunded'));
  assert.ok(!PAYMENT_STATUSES.includes('refund_pending'));
});

test('cancelling needs a refund when money was (possibly) received – COD included once collected', () => {
  assert.equal(needsRefund({ payment_status: 'paid', payment_method: 'gcash' }), true);
  assert.equal(needsRefund({ payment_status: 'verifying', payment_method: 'maya' }), true);
  assert.equal(needsRefund({ payment_status: 'paid', payment_method: 'cod' }), true);
  assert.equal(needsRefund({ payment_status: 'cod_pending', payment_method: 'cod' }), false);
  assert.equal(needsRefund({ payment_status: 'unpaid', payment_method: 'gcash' }), false);
});

test('a failed payment keeps the order in To Pay and payable', () => {
  const o = { status: 'pending', payment_status: 'failed', payment_method: 'gcash', delivery_method: 'delivery', items: [] };
  assert.equal(awaitingPayment(o), true);
  assert.equal(customerActions(o).pay, true);
  assert.equal(customerActions(o).tab, 'to_pay');
});
