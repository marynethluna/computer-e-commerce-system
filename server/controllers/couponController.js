import mongoose from 'mongoose';
import Promotion from '../models/Promotion.js';
import ClaimedCoupon from '../models/ClaimedCoupon.js';
import { asyncHandler } from '../helpers/asyncHandler.js';
import { canBeClaimed, heldSlots, isLimited } from '../services/promoService.js';

/** POST /api/coupons/claim { promotion_id } – port of Project A's /coupons/claim route (customer.auth) */
export const claim = asyncHandler(async (req, res) => {
  const userId = req.session.user_id;
  const promotionId = req.body?.promotion_id;
  const today = new Date();
  today.setHours(0, 0, 0, 0);

  const promotion = mongoose.isValidObjectId(promotionId)
    ? await Promotion.findOne({ _id: promotionId, is_active: true, $or: [{ expires_at: null }, { expires_at: { $gte: today } }] })
    : null;
  if (!promotion) return res.status(404).json({ success: false, message: 'Coupon is not available.' });

  if (await ClaimedCoupon.exists({ user_id: userId, promotion_id: promotion._id }))
    return res.status(409).json({ success: false, message: 'You already claimed this coupon.' });

  // Max uses: every redemption and every unused, unexpired claim holds one of the limited slots
  if (isLimited(promotion)) {
    const held = (await heldSlots([promotion._id])).get(String(promotion._id)) || 0;
    if (!canBeClaimed(promotion, held)) return res.status(409).json({ success: false, message: 'Sorry, this coupon has been fully claimed.' });
  }

  let expiresAt = null;
  if (promotion.claimed_validity_days > 0) expiresAt = new Date(Date.now() + promotion.claimed_validity_days * 86400000);

  await ClaimedCoupon.create({ user_id: userId, promotion_id: promotion._id, claimed_at: new Date(), expires_at: expiresAt });
  const message = `Coupon claimed!${expiresAt ? ` Expires in ${promotion.claimed_validity_days} days.` : ' It will now vanish from home.'}`;
  res.json({ success: true, message, promotion_id: String(promotion._id), expires_at: expiresAt });
});
