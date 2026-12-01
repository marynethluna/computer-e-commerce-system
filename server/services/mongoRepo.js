/**
 * Mongoose-backed data access used by cartService / checkout.
 * Mirrors the Eloquent queries in Project A's CartController, CartHelper and CheckoutController.
 */
import mongoose from 'mongoose';
import Product from '../models/Product.js';
import CartItem from '../models/CartItem.js';
import Promotion from '../models/Promotion.js';
import ClaimedCoupon from '../models/ClaimedCoupon.js';
import { hasUsesLeft } from './promoService.js';
import CustomerAddress from '../models/CustomerAddress.js';

const isObjectId = (v) => mongoose.isValidObjectId(v);
const startOfToday = () => {
  const d = new Date();
  d.setHours(0, 0, 0, 0);
  return d;
};

export const mongoRepo = {
  /** Product::where('id',$id)->where('is_active',1)->first() */
  async findActiveProduct(id) {
    if (!Number.isFinite(id)) return null;
    return Product.findOne({ _id: id, is_active: true }).lean();
  },

  /** Product::find($id) */
  async findProduct(id) {
    if (!Number.isFinite(Number(id))) return null;
    return Product.findById(Number(id)).lean();
  },

  /** Product::whereIn('id',$ids)->get()->keyBy('id') */
  async findProductsByIds(ids) {
    const rows = await Product.find({ _id: { $in: ids.filter(Number.isFinite) } }).lean();
    return new Map(rows.map((p) => [p._id, p]));
  },

  /** CustomerAddress::where('user_id',$id)->where('is_default',true)->first()->address */
  async getDefaultAddress(userId) {
    if (!isObjectId(userId)) return null;
    const addr = await CustomerAddress.findOne({ user_id: userId, is_default: true }).lean();
    return addr?.address ?? null;
  },

  /** CartController::validClaimedPromo() */
  async validClaimedPromo(userId, code) {
    if (!userId || !code || !isObjectId(userId)) return null;
    const promo = await Promotion.findOne({ code: String(code).trim().toUpperCase(), is_active: true }).lean();
    if (!promo) return null;
    if (promo.expires_at && new Date(promo.expires_at) < startOfToday()) return null;
    const claim = await ClaimedCoupon.findOne({ user_id: userId, promotion_id: promo._id }).lean();
    if (!claim) return null;
    if (claim.used_at) return null;
    if (claim.expires_at && new Date(claim.expires_at) < new Date()) return null;
    if (!hasUsesLeft(promo)) return null; // Max uses reached
    return promo;
  },

  /** Claimed, unused, unexpired coupons shown in the cart "Apply Coupon" list. */
  async listClaimedCoupons(userId) {
    if (!isObjectId(userId)) return [];
    const claims = await ClaimedCoupon.find({
      user_id: userId,
      used_at: null,
      $or: [{ expires_at: null }, { expires_at: { $gt: new Date() } }],
    })
      .populate('promotion_id')
      .lean();
    return claims
      .map((c) => c.promotion_id)
      .filter((p) => p && hasUsesLeft(p) && !(p.expires_at && new Date(p.expires_at) < startOfToday()));
  },

  /** CartHelper::syncToDb – delete the user's rows, then updateOrCreate each session row. */
  async syncToDb(userId, cart) {
    if (!isObjectId(userId)) return;
    await CartItem.deleteMany({ user_id: userId });
    const byProduct = new Map();
    for (const item of cart) byProduct.set(`${Number(item.id)}|${item.sku || ''}`, { product_id: Number(item.id), sku: item.sku || '', quantity: Number(item.qty) }); // updateOrCreate → last wins
    const docs = [...byProduct.values()].map((r) => ({ user_id: userId, ...r }));
    if (docs.length) await CartItem.insertMany(docs);
  },

  /** CartHelper::loadFromDb */
  async loadFromDb(userId) {
    if (!isObjectId(userId)) return [];
    const rows = await CartItem.find({ user_id: userId }).sort({ _id: 1 }).lean();
    return rows.map((r) => (r.sku ? { id: Number(r.product_id), sku: r.sku, qty: Number(r.quantity) } : { id: Number(r.product_id), qty: Number(r.quantity) }));
  },
};
