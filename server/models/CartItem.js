import mongoose from 'mongoose';

/**
 * CartItem – port of Project A `cart_items` table / App\Models\CartItem
 * (user_id, product_id, quantity). It is ONLY a persistence mirror of the session cart for
 * logged-in customers (CartHelper::syncToDb / loadFromDb / mergeGuestCart). The session is the
 * source of truth, exactly like the Laravel app.
 */
const cartItemSchema = new mongoose.Schema(
  {
    user_id: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    product_id: { type: Number, ref: 'Product', required: true },
    sku: { type: String, default: '' }, // chosen variation ('' = product without variations)
    quantity: { type: Number, required: true, min: 1 },
  },
  { collection: 'cart_items', versionKey: false, timestamps: { createdAt: 'created_at', updatedAt: 'updated_at' } }
);
cartItemSchema.index({ user_id: 1, product_id: 1, sku: 1 }, { unique: true });

export default mongoose.models.CartItem || mongoose.model('CartItem', cartItemSchema);
