import mongoose from 'mongoose';

/**
 * One record per payment attempt (the order keeps only a summary in `payment_status`).
 *
 *   provider  cod        Cash on Delivery / pay at store – pending until the store confirms collection
 *             manual     customer paid the store's GCash / Maya / bank account and submitted the reference;
 *                        an admin verifies it against the store account (NO payment gateway is integrated)
 *             simulated  demo-only gateway (PAYMENT_SIMULATION=true) – NOT a real financial transaction
 *
 * Records are never deleted or rewritten by refunds: refunds add `refunded_amount` and change the status to
 * partially_refunded / refunded, and are stored separately in the Refund collection.
 */
const PAYMENT_STATUS = ['pending', 'paid', 'failed', 'partially_refunded', 'refunded', 'voided'];
const historySchema = new mongoose.Schema(
  { status: String, note: { type: String, default: '' }, at: { type: Date, default: Date.now }, actor_type: { type: String, default: 'system' }, actor_name: { type: String, default: '' } },
  { _id: false }
);

const paymentSchema = new mongoose.Schema(
  {
    order_id: { type: mongoose.Schema.Types.ObjectId, ref: 'Order', required: true, index: true },
    order_number: { type: String, required: true },
    user_id: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    method: { type: String, enum: ['cod', 'gcash', 'maya', 'bank_transfer'], required: true },
    provider: { type: String, enum: ['cod', 'manual', 'simulated'], required: true },
    simulated: { type: Boolean, default: false },
    amount: { type: Number, required: true, min: 0 },
    currency: { type: String, default: 'PHP' },
    reference: { type: String, default: '' }, // transaction reference (customer receipt / simulator / COD receipt)
    payer_account: { type: String, default: '' },
    status: { type: String, enum: PAYMENT_STATUS, default: 'pending', index: true },
    submitted_at: { type: Date, default: Date.now },
    paid_at: { type: Date, default: null }, // payment date (verified / collected)
    confirmed_by: { type: { type: String, default: '' }, name: { type: String, default: '' }, id: { type: String, default: '' } },
    failure_reason: { type: String, default: '' },
    refunded_amount: { type: Number, default: 0, min: 0 },
    history: [historySchema],
  },
  { collection: 'payments', versionKey: false, timestamps: { createdAt: 'created_at', updatedAt: 'updated_at' }, toJSON: { transform(_d, r) { r.id = r._id; delete r._id; return r; } } }
);
// a transaction reference can only be used once per payment method
paymentSchema.index({ method: 1, reference: 1 }, { unique: true, partialFilterExpression: { reference: { $gt: '' } } });
// at most ONE pending payment per order → duplicate submissions are rejected by the database
paymentSchema.index({ order_id: 1 }, { unique: true, partialFilterExpression: { status: 'pending' }, name: 'one_pending_payment_per_order' });

export const PAYMENT_RECORD_STATUSES = PAYMENT_STATUS;
export default mongoose.models.Payment || mongoose.model('Payment', paymentSchema);
