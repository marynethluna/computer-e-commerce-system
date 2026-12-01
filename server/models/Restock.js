import mongoose from 'mongoose';

/**
 * Restock record – collection `restocks`.
 *
 * Admin → Restocking → "Restock" on a product creates a record that is received at once (status `received`):
 * the units are added to stock immediately. Older records may still be `ordered` / `partial` (the earlier
 * supplier-order flow); those can still be marked received or cancelled from the history list.
 *
 *   status   ordered   → placed with the supplier, nothing received yet
 *            partial   → some units received (stock already increased for those)
 *            received  → every line fully received (received_at)
 *            cancelled → closed before completion (cancelled_at); units already received stay in stock
 *
 * Receiving is the ONLY place stock goes up here: each receipt adds the units with an atomic $inc and writes a
 * StockMovement row (type "restock") in the same transaction. `receipts` is a counter used as an optimistic lock –
 * two admins receiving the same order at once can never add the units twice.
 */
const lineSchema = new mongoose.Schema(
  {
    product_id: { type: Number, required: true },
    product_name: { type: String, default: '' },
    qty_ordered: { type: Number, required: true, min: 1 },
    qty_received: { type: Number, default: 0, min: 0 },
    unit_cost: { type: Number, default: 0, min: 0 },
  },
  { _id: false }
);
const eventSchema = new mongoose.Schema(
  {
    at: { type: Date, default: Date.now },
    action: { type: String, enum: ['created', 'received', 'cancelled', 'note'], required: true },
    note: { type: String, default: '' },
    by: { type: String, default: '' },
    lines: [{ _id: false, product_id: Number, qty: Number, balance_after: Number }],
  },
  { _id: false }
);
const restockSchema = new mongoose.Schema(
  {
    restock_number: { type: String, required: true, unique: true },
    supplier: { type: String, default: '', trim: true, maxlength: 120 },
    client_key: { type: String, default: undefined }, // idempotency key of a quick restock (a double click never adds twice)
    supplier_ref: { type: String, default: '', trim: true, maxlength: 60 }, // PO / invoice / DR number
    expected_at: { type: Date, default: null },
    notes: { type: String, default: '', maxlength: 500 },
    status: { type: String, enum: ['ordered', 'partial', 'received', 'cancelled'], default: 'ordered', index: true },
    items: { type: [lineSchema], validate: (v) => v.length > 0 && v.length <= 50 },
    receipts: { type: Number, default: 0 },
    created_by: { type: String, default: '' },
    ordered_at: { type: Date, default: Date.now },
    last_received_at: { type: Date, default: null },
    received_at: { type: Date, default: null },
    cancelled_at: { type: Date, default: null },
    cancel_reason: { type: String, default: '' },
    history: [eventSchema],
  },
  { collection: 'restocks', versionKey: false, timestamps: { createdAt: 'created_at', updatedAt: 'updated_at' }, toJSON: { virtuals: true, transform(_d, r) { r.id = r._id; delete r._id; return r; } } }
);
restockSchema.virtual('total_cost').get(function totalCost() {
  return (this.items || []).reduce((s, l) => s + l.qty_ordered * (l.unit_cost || 0), 0);
});
restockSchema.index({ 'items.product_id': 1, status: 1 });
restockSchema.index({ client_key: 1 }, { unique: true, sparse: true });

export const OPEN_RESTOCK = ['ordered', 'partial'];
export default mongoose.models.Restock || mongoose.model('Restock', restockSchema);
