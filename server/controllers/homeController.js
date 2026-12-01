import Product from '../models/Product.js';
import Promotion from '../models/Promotion.js';
import ClaimedCoupon from '../models/ClaimedCoupon.js';
import { asyncHandler } from '../helpers/asyncHandler.js';
import { canBeClaimed, heldSlots, isLimited } from '../services/promoService.js';
import { storefront, shopList } from '../services/catalogRules.js';

/** Port of Project A HomeController@index: up to 12 featured products + up to 3 claimable coupons. */
export const getHome = asyncHandler(async (req, res) => {
  const sort = { is_best_seller: -1, created_at: -1, _id: 1 };
  // discontinued items never appear; out-of-stock ones go after the in-stock ones
  let docs = await Product.find(storefront({ is_featured: true })).sort(sort);
  if (docs.length === 0) docs = await Product.find(storefront()).sort(sort);
  const featured = await shopList(docs, 12);

  const today = new Date();
  today.setHours(0, 0, 0, 0);
  const userId = req.session.user_id;
  let excluded = [];
  if (userId) excluded = (await ClaimedCoupon.find({ user_id: userId }).lean()).map((c) => c.promotion_id);

  const candidates = await Promotion.find({
    is_active: true,
    _id: { $nin: excluded },
    $or: [{ expires_at: null }, { expires_at: { $gte: today } }],
  })
    .sort({ created_at: -1 })
    .limit(20);
  // Hide codes whose Max uses are all taken (fully claimed / redeemed)
  const held = await heldSlots(candidates.filter(isLimited).map((p) => p._id));
  const activeCoupons = candidates.filter((p) => canBeClaimed(p, held.get(String(p._id)))).slice(0, 3);

  res.json({ featured, activeCoupons, isLoggedIn: Boolean(userId) });
});
