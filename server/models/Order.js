import mongoose from 'mongoose';

/** Port of Project A App\Models\Order + OrderItem (order items embedded). */
const orderItemSchema = new mongoose.Schema(
  {
    product_id: { type: Number, ref: 'Product', required: true },
    product_name: { type: String, required: true },
    image: { type: String, default: '' },
    price: { type: Number, required: true },
    quantity: { type: Number, required: true, min: 1 },
  },
  { _id: false }
);

const orderSchema = new mongoose.Schema(
  {
    user_id: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    order_number: { type: String, required: true, unique: true },
    status: { type: String, default: 'active' }, // active → completed ("Order received") | cancelled
    completed_at: { type: Date, default: null },
    items: [orderItemSchema],
    subtotal: Number,
    delivery_fee: Number,
    discount: Number,
    total: Number,
    delivery_method: { type: String, enum: ['delivery', 'pickup'], default: 'delivery' },
    payment_method: { type: String, enum: ['cod', 'gcash', 'maya', 'bank_transfer'], default: 'cod' },
    promo_code: { type: String, default: null },
    delivery_address: String,
    delivery_city: String,
    delivery_province: String,
    delivery_zip: String,
    delivery_notes: String,
    gift_note: String,
    preferred_delivery_time: String,
    is_free_delivery: { type: Boolean, default: false },
    customer_name: String,
    customer_email: String,
    customer_phone: String,
  },
  {
    collection: 'orders',
    versionKey: false,
    timestamps: { createdAt: 'created_at', updatedAt: 'updated_at' },
    toJSON: { transform(_d, ret) { ret.id = ret._id; delete ret._id; return ret; } },
  }
);

export default mongoose.models.Order || mongoose.model('Order', orderSchema);
