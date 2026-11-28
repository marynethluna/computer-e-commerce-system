import mongoose from 'mongoose';

/** Port of Project A App\Models\ClaimedCoupon (user ↔ promotion claim, single use). */
const claimedCouponSchema = new mongoose.Schema(
  {
    user_id: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    promotion_id: { type: mongoose.Schema.Types.ObjectId, ref: 'Promotion', required: true },
    claimed_at: { type: Date, default: Date.now },
    used_at: { type: Date, default: null },
    expires_at: { type: Date, default: null },
  },
  { collection: 'claimed_coupons', versionKey: false, timestamps: { createdAt: 'created_at', updatedAt: 'updated_at' } }
);
claimedCouponSchema.index({ user_id: 1, promotion_id: 1 }, { unique: true });

export default mongoose.models.ClaimedCoupon || mongoose.model('ClaimedCoupon', claimedCouponSchema);
