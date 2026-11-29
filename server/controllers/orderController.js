import Order from '../models/Order.js';
import Review from '../models/Review.js';
import { asyncHandler } from '../helpers/asyncHandler.js';
import { canMarkReceived } from '../services/reviewService.js';

/** Adds `reviewed_product_ids` so the UI can show "Write a review" / "Reviewed" per item (JanShop orders.php). */
async function withReviewFlags(userId, orders) {
  const list = Array.isArray(orders) ? orders : [orders];
  const reviews = await Review.find({ user_id: userId, order_id: { $in: list.map((o) => o._id) } }, { order_id: 1, product_id: 1 }).lean();
  return list.map((o) => ({
    ...o.toJSON(),
    reviewed_product_ids: reviews.filter((r) => String(r.order_id) === String(o._id)).map((r) => r.product_id),
  }));
}

/** GET /api/orders – the customer's orders (newest first) */
export const myOrders = asyncHandler(async (req, res) => {
  const orders = await Order.find({ user_id: req.session.user_id }).sort({ created_at: -1 });
  res.json(await withReviewFlags(req.session.user_id, orders));
});

/** GET /api/orders/:orderNumber – order confirmation / details */
export const showOrder = asyncHandler(async (req, res) => {
  const order = await Order.findOne({ user_id: req.session.user_id, order_number: req.params.orderNumber });
  if (!order) return res.status(404).json({ success: false, message: 'Order not found' });
  res.json((await withReviewFlags(req.session.user_id, order))[0]);
});

/** POST /api/orders/:orderNumber/receive – JanShop receive_order.php ("Order received" → Completed). */
export const receiveOrder = asyncHandler(async (req, res) => {
  const order = await Order.findOne({ user_id: req.session.user_id, order_number: req.params.orderNumber });
  if (!order) return res.status(404).json({ success: false, message: 'Order not found' });
  if (!canMarkReceived(order.status)) {
    const msg = ['completed', 'cancelled'].includes(order.status) ? `This order is already ${order.status}.` : 'You can confirm receipt once your order is out for delivery or ready for pick-up.';
    return res.status(422).json({ success: false, message: msg });
  }
  order.status = 'completed';
  order.completed_at = new Date();
  order.status_history = [...(order.status_history || []), { status: 'completed', at: new Date() }];
  await order.save();
  res.json({ success: true, message: 'Order marked as received. You can now review its items.', order: (await withReviewFlags(req.session.user_id, order))[0] });
});
