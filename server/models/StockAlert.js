import mongoose from 'mongoose';

/**
 * "Notify me when available" subscription (collection stock_alerts).
 *
 *   status  waiting  → still out of stock; checked by services/stockAlertService.js
 *           notified → back in stock, the message was sent (notified_at)
 *           closed   → product discontinued / removed / unsubscribed (closed_reason)
 *
 * One WAITING alert per product + channel + contact (partial unique index), so pressing the button twice never
 * sends two messages. Alerts are per product.
 */
const stockAlertSchema = new mongoose.Schema(
  {
    product_id: { type: Number, required: true, index: true },
    product_name: { type: String, default: '' },
    channel: { type: String, enum: ['email', 'sms'], required: true },
    contact: { type: String, required: true, trim: true, maxlength: 120 }, // email (lowercase) or 09XXXXXXXXX
    user_id: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
    status: { type: String, enum: ['waiting', 'notified', 'closed'], default: 'waiting', index: true },
    notified_at: { type: Date, default: null },
    closed_reason: { type: String, default: '' },
    message_id: { type: mongoose.Schema.Types.ObjectId, ref: 'OutboundMessage', default: null },
  },
  { collection: 'stock_alerts', versionKey: false, timestamps: { createdAt: 'created_at', updatedAt: 'updated_at' } }
);
stockAlertSchema.index({ product_id: 1, channel: 1, contact: 1 }, { unique: true, partialFilterExpression: { status: 'waiting' } });

export default mongoose.models.StockAlert || mongoose.model('StockAlert', stockAlertSchema);
