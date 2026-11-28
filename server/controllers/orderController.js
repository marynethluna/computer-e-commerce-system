import Order from '../models/Order.js';
import { asyncHandler } from '../helpers/asyncHandler.js';

/** GET /api/orders – the customer's orders (newest first) */
export const myOrders = asyncHandler(async (req, res) => {
  res.json(await Order.find({ user_id: req.session.user_id }).sort({ created_at: -1 }));
});

/** GET /api/orders/:orderNumber – order confirmation / details */
export const showOrder = asyncHandler(async (req, res) => {
  const order = await Order.findOne({ user_id: req.session.user_id, order_number: req.params.orderNumber });
  if (!order) return res.status(404).json({ success: false, message: 'Order not found' });
  res.json(order);
});
