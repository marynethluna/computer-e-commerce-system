import mongoose from 'mongoose';
import Product from '../models/Product.js';
import Order from '../models/Order.js';
import Review from '../models/Review.js';
import { asyncHandler } from '../helpers/asyncHandler.js';
import { pickReviewableOrder, reviewEligibility, validateReview, summarize, displayName } from '../services/reviewService.js';

/** Resolve :id (numeric product id or slug) → active product. */
async function findProduct(id) {
  return /^\d+$/.test(String(id))
    ? Product.findOne({ _id: Number(id), is_active: true, discontinued_at: null })
    : Product.findOne({ slug: id, is_active: true, discontinued_at: null });
}

/** Recompute the denormalised rating on the product (used by cards, sorting and the detail header). */
export async function refreshProductRating(productId) {
  const rows = await Review.find({ product_id: productId }, { rating: 1 }).lean();
  const { average, count } = summarize(rows);
  await Product.updateOne({ _id: productId }, { $set: { rating_avg: average, rating_count: count } });
  return { average, count };
}

async function viewerState(req, productId) {
  const userId = req.session?.user_id;
  if (!userId || !mongoose.isValidObjectId(userId)) return { isLoggedIn: false, eligibility: 'login' };
  const [orders, reviews] = await Promise.all([
    Order.find({ user_id: userId, 'items.product_id': productId }, { status: 1, items: 1 }).sort({ created_at: 1 }).lean(),
    Review.find({ user_id: userId, product_id: productId }, { order_id: 1, product_id: 1 }).lean(),
  ]);
  return { isLoggedIn: true, eligibility: reviewEligibility({ isLoggedIn: true, orders, reviews, productId }) };
}

/** GET /api/products/:id/reviews – JanShop product.php reviews block (summary + list + can-review state). */
export const listReviews = asyncHandler(async (req, res) => {
  const product = await findProduct(req.params.id);
  if (!product) return res.status(404).json({ success: false, message: 'Product not found' });

  const reviews = await Review.find({ product_id: product._id }).sort({ created_at: -1 }).limit(100);
  res.json({ ...summarize(reviews), reviews, viewer: await viewerState(req, product._id) });
});

/** POST /api/products/:id/reviews {rating, review} – JanShop add_review.php (login + completed order required). */
export const createReview = asyncHandler(async (req, res) => {
  const product = await findProduct(req.params.id);
  if (!product) return res.status(404).json({ success: false, message: 'Product not found' });

  const v = validateReview(req.body);
  if (!v.ok) return res.status(422).json({ success: false, message: v.message });

  const userId = req.session.user_id;
  const [orders, mine] = await Promise.all([
    Order.find({ user_id: userId, 'items.product_id': product._id }, { status: 1, items: 1 }).sort({ created_at: 1 }).lean(),
    Review.find({ user_id: userId, product_id: product._id }, { order_id: 1, product_id: 1 }).lean(),
  ]);
  const order = pickReviewableOrder(orders, mine, product._id);
  if (!order) {
    return res.status(403).json({
      success: false,
      message: 'You can review this product after your order has been marked as received.',
    });
  }

  try {
    await Review.create({
      product_id: product._id,
      user_id: userId,
      order_id: order._id,
      rating: v.rating,
      review: v.review,
      reviewer_name: displayName(req.session.first_name, req.session.last_name),
    });
  } catch (e) {
    if (e?.code === 11000) return res.status(409).json({ success: false, message: 'You have already reviewed this order.' });
    throw e;
  }
  await refreshProductRating(product._id);

  const reviews = await Review.find({ product_id: product._id }).sort({ created_at: -1 }).limit(100);
  res.status(201).json({
    success: true,
    message: 'Thanks! Your review has been posted.',
    ...summarize(reviews),
    reviews,
    viewer: await viewerState(req, product._id),
  });
});
