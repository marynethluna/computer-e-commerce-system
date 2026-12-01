import mongoose from 'mongoose';

/**
 * Stock ledger – one row per inventory change, written in the SAME transaction as the stock update.
 *
 *   type      reserve        checkout took stock for an order (−)
 *             release        cancelled / expired order gave it back (+)
 *             deduct         stock taken on seller confirmation for an order that held no reservation (−)
 *             return_restock returned item put back on the shelf (+)
 *             adjustment     admin changed the stock level (±)
 *             initial        new product / seed (+)
 *             restock        units added via Admin → Restocking (+)
 *
 * `ref` (unique, only for order/return movements) makes the database reject a second deduction or restore
 * for the same order + product, even if application-level guards were bypassed.
 */
const stockMovementSchema = new mongoose.Schema(
  {
    product_id: { type: Number, required: true, index: true },
    product_name: { type: String, default: '' },
    type: { type: String, enum: ['reserve', 'release', 'deduct', 'return_restock', 'adjustment', 'initial', 'restock'], required: true },
    quantity: { type: Number, required: true }, // signed change
    balance_after: { type: Number, default: null }, // stock of the product after the change
    order_id: { type: mongoose.Schema.Types.ObjectId, ref: 'Order', default: null, index: true },
    order_number: { type: String, default: '' },
    return_id: { type: mongoose.Schema.Types.ObjectId, ref: 'ReturnRequest', default: null },
    restock_id: { type: mongoose.Schema.Types.ObjectId, ref: 'Restock', default: null },
    restock_number: { type: String, default: '' },
    note: { type: String, default: '' },
    actor_type: { type: String, enum: ['customer', 'admin', 'system'], default: 'system' },
    actor_name: { type: String, default: '' },
    actor_id: { type: String, default: '' },
    ref: { type: String }, // idempotency key: `${order_id}:${type}:${product_id}`
    at: { type: Date, default: Date.now, index: true },
  },
  { collection: 'stock_movements', versionKey: false, toJSON: { transform(_d, r) { r.id = r._id; delete r._id; return r; } } }
);
stockMovementSchema.index({ ref: 1 }, { unique: true, partialFilterExpression: { ref: { $type: 'string' } } });
stockMovementSchema.index({ product_id: 1, at: -1 });

export default mongoose.models.StockMovement || mongoose.model('StockMovement', stockMovementSchema);
