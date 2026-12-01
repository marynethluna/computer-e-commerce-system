/**
 * Customer "My Purchases" API. Customers only ever load their own orders (user_id from the session);
 * every state change goes through services/orderService.js (transactions + lifecycle rules + logs).
 */
import Order from '../models/Order.js';
import Review from '../models/Review.js';
import ReturnRequest from '../models/ReturnRequest.js';
import Product from '../models/Product.js';
import { asyncHandler } from '../helpers/asyncHandler.js';
import { saveDataUrl } from '../helpers/uploads.js';
import { validateReview, displayName } from '../services/reviewService.js';
import { refreshProductRating } from './reviewController.js';
import { runOrderJobs } from '../services/orderJobs.js';
import * as svc from '../services/orderService.js';
import { REVIEWABLE } from '../services/orderLifecycle.js';

const MAX_REVIEW_PHOTOS = 3;

/** Attach review flags + return requests + allowed actions (customerView). */
async function present(userId, orders) {
  const list = Array.isArray(orders) ? orders : [orders];
  const [reviews, returns, money] = await Promise.all([
    Review.find({ user_id: userId, order_id: { $in: list.map((o) => o._id) } }, { order_id: 1, product_id: 1 }).lean(),
    ReturnRequest.find({ user_id: userId, order_number: { $in: list.map((o) => o.order_number) } }, { request_number: 1, order_number: 1, product_id: 1, sku: 1, status: 1, created_at: 1 }).lean(),
    svc.moneyFor(list.map((o) => o._id)),
  ]);
  return list.map((o) =>
    svc.customerView(o, {
      ...money(o._id),
      reviewedIds: reviews.filter((r) => String(r.order_id) === String(o._id)).map((r) => r.product_id),
      returns: returns.filter((r) => r.order_number === o.order_number).map((r) => ({ id: r._id, request_number: r.request_number, product_id: r.product_id, sku: r.sku || '', status: r.status, created_at: r.created_at })),
    })
  );
}
const mine = (req) => ({ user_id: req.session.user_id, order_number: String(req.params.orderNumber) });

/** GET /api/orders – the customer's orders (newest first) with tab + actions per order */
export const myOrders = asyncHandler(async (req, res) => {
  await runOrderJobs({ user_id: req.session.user_id }); // expire unpaid / auto-complete before showing
  const orders = await Order.find({ user_id: req.session.user_id }).sort({ created_at: -1 });
  res.json(await present(req.session.user_id, orders));
});

/** GET /api/orders/:orderNumber – order details, tracking and history */
export const showOrder = asyncHandler(async (req, res) => {
  await runOrderJobs(mine(req));
  const order = await Order.findOne(mine(req));
  if (!order) return res.status(404).json({ success: false, message: 'Order not found' });
  res.json((await present(req.session.user_id, order))[0]);
});

const respond = async (req, res, result, status = 200) =>
  res.status(status).json({ success: true, message: result.message, order: (await present(req.session.user_id, result.order))[0] });

/**
 * POST /api/orders/:orderNumber/pay { reference } – submit an online payment for verification
 *                                   { simulate: true } – demo simulator (labelled SIMULATED, still admin-confirmed)
 */
export const payOrder = asyncHandler(async (req, res) =>
  respond(req, res, await svc.submitPayment(req.params.orderNumber, req.session.user_id, svc.customerActor(req), req.body?.reference, { simulate: req.body?.simulate === true || req.body?.simulate === 'true' }))
);

/** POST /api/orders/:orderNumber/cancel { reason } – cancel (pending) or request cancellation (preparing / ready) */
export const cancelOrder = asyncHandler(async (req, res) => respond(req, res, await svc.customerCancel(req.params.orderNumber, req.session.user_id, svc.customerActor(req), req.body?.reason)));

/** POST /api/orders/:orderNumber/receive – "Order received" (marks delivered if needed, then completed) */
export const receiveOrder = asyncHandler(async (req, res) => respond(req, res, await svc.confirmReceived(req.params.orderNumber, req.session.user_id, svc.customerActor(req))));

/** POST /api/orders/:orderNumber/reviews { product_id, rating, review, photos[] } – rate one item of a delivered order */
export const reviewItem = asyncHandler(async (req, res) => {
  const order = await Order.findOne(mine(req));
  if (!order) return res.status(404).json({ success: false, message: 'Order not found' });
  if (!REVIEWABLE.includes(order.status)) return res.status(409).json({ success: false, message: 'You can rate items once the order has been delivered.' });
  const productId = Number(req.body?.product_id);
  if (!order.items.some((i) => i.product_id === productId)) return res.status(422).json({ success: false, message: 'That product is not part of this order.' });
  const v = validateReview(req.body);
  if (!v.ok) return res.status(422).json({ success: false, message: v.message });
  const photosIn = [].concat(req.body?.photos || []).filter(Boolean);
  if (photosIn.length > MAX_REVIEW_PHOTOS) return res.status(422).json({ success: false, message: `You can add up to ${MAX_REVIEW_PHOTOS} photos.` });
  if (await Review.exists({ order_id: order._id, product_id: productId })) return res.status(409).json({ success: false, message: 'You already rated this item for this order.' });
  const photos = [];
  for (const p of photosIn) photos.push(await saveDataUrl(p, 'reviews'));
  try {
    await Review.create({ product_id: productId, user_id: req.session.user_id, order_id: order._id, rating: v.rating, review: v.review, photos, reviewer_name: displayName(req.session.first_name, req.session.last_name) });
  } catch (e) {
    if (e?.code === 11000) return res.status(409).json({ success: false, message: 'You already rated this item for this order.' });
    throw e;
  }
  if (await Product.exists({ _id: productId })) await refreshProductRating(productId);
  if (order.status === 'delivered') await svc.completeAfterReview(order._id, svc.customerActor(req));
  const fresh = await Order.findById(order._id);
  res.status(201).json({ success: true, message: 'Thanks for your review!', order: (await present(req.session.user_id, fresh))[0] });
});
