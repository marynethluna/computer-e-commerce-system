import mongoose from 'mongoose';

/** Port of Project A App\Models\Promotion (claimable coupons used by the cart's select_promo action). */
const promotionSchema = new mongoose.Schema(
  {
    code: { type: String, required: true, unique: true, uppercase: true, trim: true },
    description: { type: String, default: '' },
    discount_type: { type: String, enum: ['percentage', 'fixed'], default: 'fixed' },
    discount_value: { type: Number, default: 0, min: 0 },
    min_order: { type: Number, default: 0 },
    max_uses: { type: Number, default: null },
    used_count: { type: Number, default: 0 },
    is_active: { type: Boolean, default: true },
    // true while the system has switched the code off because every Max use was redeemed (switched back on if a slot frees up)
    auto_inactive: { type: Boolean, default: false },
    is_free_delivery: { type: Boolean, default: false },
    expires_at: { type: Date, default: null },
    claimed_validity_days: { type: Number, default: null },
  },
  {
    collection: 'promotions',
    versionKey: false,
    timestamps: { createdAt: 'created_at', updatedAt: 'updated_at' },
    toJSON: { transform(_d, ret) { ret.id = ret._id; delete ret._id; return ret; } },
  }
);

export default mongoose.models.Promotion || mongoose.model('Promotion', promotionSchema);
