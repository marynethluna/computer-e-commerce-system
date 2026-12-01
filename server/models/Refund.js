import mongoose from 'mongoose';

/**
 * Refund records – separate from the payment they refund (which is preserved).
 *
 *   requested → under_review → approved → processing → completed
 *                            ↘ rejected (reason required)      ↘ failed → processing (retry)
 *
 * source  cancellation  a paid order was cancelled (opened automatically, approved by policy when the
 *                       payment was verified, under review when the payment was still being verified)
 *         return        a return / refund request (follows the return's review)
 *         adjustment    partial refund issued by an admin (price adjustment, goodwill) with an idempotency key
 *
 * Duplicates are prevented by `source_key` (one refund per cancellation / return request) and a unique
 * `refund_reference`; amounts are capped by the payment's remaining refundable balance (services/refundService.js).
 */
export const REFUND_STATUSES = ['requested', 'under_review', 'approved', 'rejected', 'processing', 'completed', 'failed'];
export const OPEN_REFUND = ['requested', 'under_review', 'approved', 'processing', 'failed'];

const historySchema = new mongoose.Schema(
  { status: String, note: { type: String, default: '' }, at: { type: Date, default: Date.now }, actor_type: { type: String, default: 'system' }, actor_name: { type: String, default: '' } },
  { _id: false }
);

const refundSchema = new mongoose.Schema(
  {
    refund_number: { type: String, required: true, unique: true },
    order_id: { type: mongoose.Schema.Types.ObjectId, ref: 'Order', required: true, index: true },
    order_number: { type: String, required: true },
    user_id: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    customer_name: { type: String, default: '' },
    payment_id: { type: mongoose.Schema.Types.ObjectId, ref: 'Payment', default: null },
    original_payment_reference: { type: String, default: '' },
    return_id: { type: mongoose.Schema.Types.ObjectId, ref: 'ReturnRequest', default: null },
    source: { type: String, enum: ['cancellation', 'return', 'adjustment'], required: true },
    source_key: { type: String, required: true, unique: true },
    amount: { type: Number, required: true, min: 0 },
    reason: { type: String, default: '' },
    method: { type: String, default: '' }, // gcash | maya | bank_transfer | cod (cash) | store_credit
    payout_account: { type: String, default: '' },
    refund_reference: { type: String, default: '' },
    status: { type: String, enum: REFUND_STATUSES, default: 'requested', index: true },
    requested_at: { type: Date, default: Date.now },
    reviewed_at: { type: Date, default: null },
    approved_at: { type: Date, default: null },
    processing_at: { type: Date, default: null },
    completed_at: { type: Date, default: null },
    rejection_reason: { type: String, default: '' },
    failure_reason: { type: String, default: '' },
    processed_by: { name: { type: String, default: '' }, id: { type: String, default: '' } }, // responsible administrator
    history: [historySchema],
  },
  { collection: 'refunds', versionKey: false, timestamps: { createdAt: 'created_at', updatedAt: 'updated_at' }, toJSON: { transform(_d, r) { r.id = r._id; delete r._id; return r; } } }
);
refundSchema.index({ refund_reference: 1 }, { unique: true, partialFilterExpression: { refund_reference: { $gt: '' } } });

export default mongoose.models.Refund || mongoose.model('Refund', refundSchema);
