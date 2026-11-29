/** Port of Project A Admin\OrderController + CustomerController. */
import Order from '../../models/Order.js';
import User from '../../models/User.js';
import Product from '../../models/Product.js';
import CustomerAddress from '../../models/CustomerAddress.js';
import { asyncHandler } from '../../helpers/asyncHandler.js';

const fail = (res, message, status = 422) => res.status(status).json({ success: false, message });
export const STATUSES = ['active', 'preparing', 'ready', 'delivered', 'completed', 'cancelled'];
const rx = (s) => new RegExp(String(s).replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'i');

export const listOrders = asyncHandler(async (req, res) => {
  const { status = '', search = '', method = '' } = req.query;
  const page = Math.max(1, Number(req.query.page) || 1), per = 15;
  const q = {};
  if (STATUSES.includes(status)) q.status = status;
  if (['delivery', 'pickup'].includes(method)) q.delivery_method = method;
  if (search) q.$or = [{ order_number: rx(search) }, { customer_name: rx(search) }, { customer_email: rx(search) }, { customer_phone: rx(search) }];
  const [rows, total, counts] = await Promise.all([
    Order.find(q).sort({ created_at: -1 }).skip((page - 1) * per).limit(per),
    Order.countDocuments(q),
    Order.aggregate([{ $group: { _id: '$status', n: { $sum: 1 } } }]),
  ]);
  const byStatus = Object.fromEntries(STATUSES.map((s) => [s, 0]));
  counts.forEach((c) => { if (c._id in byStatus) byStatus[c._id] = c.n; });
  res.json({ orders: rows, total, page, pages: Math.max(1, Math.ceil(total / per)), counts: { all: Object.values(byStatus).reduce((a, b) => a + b, 0), ...byStatus } });
});

export const updateOrderStatus = asyncHandler(async (req, res) => {
  const status = String(req.body?.status || '');
  if (!STATUSES.includes(status)) return fail(res, 'Invalid status.');
  const order = await Order.findById(req.params.id);
  if (!order) return fail(res, 'Order not found', 404);
  if (order.status === status) return res.json({ success: true, message: 'No change.', order });
  if (order.status === 'cancelled') return fail(res, 'Cancelled orders cannot be reopened.');
  if (status === 'cancelled') {
    order.cancelled_at = new Date();
    order.cancellation_reason = String(req.body?.reason || 'Cancelled by HEXORA TECH').slice(0, 255);
    await Promise.all(order.items.map((it) => Product.updateOne({ _id: it.product_id }, { $inc: { stock: it.quantity } })));
  }
  if (status === 'completed') order.completed_at = new Date();
  order.status = status;
  order.status_history.push({ status, at: new Date() });
  await order.save();
  res.json({ success: true, message: `Order ${order.order_number} is now ${status}.`, order });
});

export const listCustomers = asyncHandler(async (req, res) => {
  const { search = '', status = '' } = req.query;
  const q = {};
  if (search) q.$or = [{ first_name: rx(search) }, { last_name: rx(search) }, { email: rx(search) }, { phone: rx(search) }];
  if (status === 'active') q.is_active = { $ne: false };
  if (status === 'inactive') q.is_active = false;
  const users = await User.find(q).sort({ created_at: -1 }).limit(200).lean();
  const stats = await Order.aggregate([
    { $match: { user_id: { $in: users.map((u) => u._id) } } },
    { $group: { _id: '$user_id', orders: { $sum: 1 }, spent: { $sum: { $cond: [{ $ne: ['$status', 'cancelled'] }, '$total', 0] } }, last: { $max: '$created_at' } } },
  ]);
  const map = Object.fromEntries(stats.map((s) => [String(s._id), s]));
  res.json(users.map((u) => ({ id: u._id, first_name: u.first_name, last_name: u.last_name, email: u.email, phone: u.phone, profile_picture: u.profile_picture, is_active: u.is_active !== false, created_at: u.created_at, orders: map[String(u._id)]?.orders || 0, spent: map[String(u._id)]?.spent || 0, last_order: map[String(u._id)]?.last || null })));
});

export const showCustomer = asyncHandler(async (req, res) => {
  const user = await User.findById(req.params.id);
  if (!user) return fail(res, 'Customer not found', 404);
  const [addresses, orders] = await Promise.all([CustomerAddress.find({ user_id: user._id }).sort({ is_default: -1 }).lean(), Order.find({ user_id: user._id }).sort({ created_at: -1 }).lean()]);
  const byStatus = Object.fromEntries(STATUSES.map((s) => [s, 0]));
  orders.forEach((o) => { byStatus[o.status] = (byStatus[o.status] || 0) + 1; });
  const paid = orders.filter((o) => o.status !== 'cancelled');
  res.json({
    customer: user,
    addresses: addresses.map((a) => ({ ...a, id: a._id })),
    stats: { orders: orders.length, spent: paid.reduce((s, o) => s + o.total, 0), avgOrder: paid.length ? paid.reduce((s, o) => s + o.total, 0) / paid.length : 0, byStatus, lastOrder: orders[0]?.created_at || null },
    recentOrders: orders.slice(0, 8).map((o) => ({ id: o._id, order_number: o.order_number, status: o.status, total: o.total, created_at: o.created_at, items: o.items.length })),
  });
});

export const toggleCustomer = asyncHandler(async (req, res) => {
  const user = await User.findById(req.params.id);
  if (!user) return fail(res, 'Customer not found', 404);
  user.is_active = user.is_active === false;
  await user.save();
  res.json({ success: true, message: `${user.first_name}'s account ${user.is_active ? 'reactivated' : 'deactivated'}.`, customer: user });
});
