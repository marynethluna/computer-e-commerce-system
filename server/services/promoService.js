/**
 * Promo code usage limits ("Max uses").
 *
 *   max_uses   = how many orders, across ALL customers, may redeem the code (null / 0 = unlimited)
 *   used_count = orders that redeemed it (+1 at checkout, −1 if that order is later cancelled)
 *
 * Every customer can still claim a code once and use it once (ClaimedCoupon is unique per user + promo).
 * Claims count against the limit while they are still usable, so once every slot is held by an unused
 * claim or a redemption, the code shows as "fully claimed". Claims that expire unused free their slot.
 * The final guard is redeem(): an atomic conditional increment inside the checkout transaction, so two
 * customers can never take the last slot at the same time.
 *
 * Fully redeemed (used_count >= max_uses) → the code is switched OFF automatically (is_active=false,
 * auto_inactive=true). If a redemption is given back (cancelled order) or the admin raises Max uses,
 * an auto-switched-off code becomes active again. A code the admin paused by hand stays paused.
 */
import Promotion from '../models/Promotion.js';
import ClaimedCoupon from '../models/ClaimedCoupon.js';

export class PromoError extends Error {
  name = 'PromoError';
  status = 409;
}

export const isLimited = (p) => Number(p?.max_uses) > 0;

/** True while the code still has redemptions left (used_count < max_uses). */
export const hasUsesLeft = (p) => !isLimited(p) || Number(p.used_count || 0) < Number(p.max_uses);

/** Pure rule used by claim + the home page: a slot is held by every redemption and every unused, unexpired claim. */
export const canBeClaimed = (p, held) => !isLimited(p) || Number(held || 0) < Number(p.max_uses);

/** Map promotionId → slots currently held (claims that were used, or are unused and not yet expired). */
export async function heldSlots(promotionIds) {
  const ids = promotionIds.filter(Boolean);
  if (!ids.length) return new Map();
  const rows = await ClaimedCoupon.aggregate([
    {
      $match: {
        promotion_id: { $in: ids },
        $or: [{ used_at: { $ne: null } }, { expires_at: null }, { expires_at: { $gt: new Date() } }],
      },
    },
    { $group: { _id: '$promotion_id', n: { $sum: 1 } } },
  ]);
  return new Map(rows.map((r) => [String(r._id), r.n]));
}

const FULL = { max_uses: { $gt: 0 }, $expr: { $gte: ['$used_count', '$max_uses'] } };
const NOT_FULL = { $or: [{ max_uses: null }, { max_uses: { $lte: 0 } }, { $expr: { $lt: ['$used_count', '$max_uses'] } }] };
/** Keep is_active in step with Max uses (see header). `filter` narrows it to one promo; runs inside `session` when given. */
export async function syncFullyRedeemed(filter = {}, session = null) {
  const opt = session ? { session } : {};
  await Promotion.updateMany({ ...filter, is_active: true, ...FULL }, { $set: { is_active: false, auto_inactive: true } }, opt);
  await Promotion.updateMany({ ...filter, auto_inactive: true, ...NOT_FULL }, { $set: { is_active: true, auto_inactive: false } }, opt);
}

/** Atomically take one redemption inside the checkout transaction; throws PromoError when the limit is reached. */
export async function redeem(promoId, userId, session) {
  const res = await Promotion.updateOne(
    { _id: promoId, $or: [{ max_uses: null }, { max_uses: { $lte: 0 } }, { $expr: { $lt: ['$used_count', '$max_uses'] } }] },
    { $inc: { used_count: 1 } },
    { session }
  );
  if (!res.matchedCount) throw new PromoError('This promo code has reached its usage limit, so it was removed from your order. Please review your total and place the order again.');
  const claim = await ClaimedCoupon.updateOne({ user_id: userId, promotion_id: promoId, used_at: null }, { $set: { used_at: new Date() } }, { session });
  if (!claim.modifiedCount) throw new PromoError('This coupon was already used on another order.');
  await syncFullyRedeemed({ _id: promoId }, session); // last slot taken → switch the code off
}

/**
 * Cancelled order → give the voucher back (once): frees the redemption and makes the customer's claim usable
 * again if it has not expired. Returns the code that was returned, or null.
 */
export async function restore(order, session) {
  if (!order.promo_code || order.promo_restored_at) return null;
  const promo = await Promotion.findOne({ code: order.promo_code }, { _id: 1 }, { session }).lean();
  order.promo_restored_at = new Date();
  if (!promo) return null;
  await Promotion.updateOne({ _id: promo._id, used_count: { $gt: 0 } }, { $inc: { used_count: -1 } }, { session });
  await ClaimedCoupon.updateOne({ user_id: order.user_id, promotion_id: promo._id, used_at: { $ne: null } }, { $set: { used_at: null } }, { session });
  await syncFullyRedeemed({ _id: promo._id }, session); // a slot is free again → switch an auto-paused code back on
  return order.promo_code;
}
