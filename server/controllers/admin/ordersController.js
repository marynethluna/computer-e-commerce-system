/** Port of Project A Admin\OrderController + CustomerController. */
import Order from '../../models/Order.js';
import User from '../../models/User.js';
import CustomerAddress from '../../models/CustomerAddress.js';
import mongoose from 'mongoose';
import Review from '../../models/Review.js';
import ReturnRequest from '../../models/ReturnRequest.js';
import { asyncHandler } from '../../helpers/asyncHandler.js';
import * as svc from '../../services/orderService.js';
import { availability } from '../../services/inventoryService.js';
import Refund, { OPEN_REFUND, REFUND_STATUSES } from '../../models/Refund.js';
import StockMovement from '../../models/StockMovement.js';
import { refundable } from '../../services/refundService.js';
import Payment from '../../models/Payment.js';
import { runOrderJobs } from '../../services/orderJobs.js';
import { ORDER_STATUSES, PAYMENT_STATUSES, ADMIN_SECTIONS } from '../../services/orderLifecycle.js';
import { OPEN_RETURN_STATUSES } from '../../services/returnLifecycle.js';

const fail = (res, message, status = 422) => res.status(status).json({ success: false, message });
export const STATUSES = ORDER_STATUSES;
const rx = (s) => new RegExp(String(s).replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'i');
const SECTIONS = Object.keys(ADMIN_SECTIONS);

/** Admin view of one order: + stock check, review flags and return requests. */
async function present(orders, { withStock = false } = {}) {
  const list = Array.isArray(orders) ? orders : [orders];
  const ids = list.map((o) => o._id);
  const [reviews, returns, money, ledger] = await Promise.all([
    Review.find({ order_id: { $in: ids } }, { order_id: 1, product_id: 1 }).lean(),
    ReturnRequest.find({ order_number: { $in: list.map((o) => o.order_number) } }, { request_number: 1, order_number: 1, product_id: 1, status: 1 }).lean(),
    svc.moneyFor(ids),
    withStock ? StockMovement.find({ order_id: { $in: ids } }).sort({ at: 1 }).lean() : [],
  ]);
  return Promise.all(
    list.map(async (o) => {
      const { payments, refunds } = money(o._id);
      const settled = [...payments].reverse().find((p) => ['paid', 'partially_refunded', 'refunded'].includes(p.status));
      return {
        ...o.toJSON(),
        reviewed_product_ids: reviews.filter((r) => String(r.order_id) === String(o._id)).map((r) => r.product_id),
        returns: returns.filter((r) => r.order_number === o.order_number).map((r) => ({ id: r._id, request_number: r.request_number, product_id: r.product_id, status: r.status })),
        stock: withStock || ['pending', 'preparing'].includes(o.status) ? await availability(o) : undefined,
        payments: payments.map((p) => ({ ...p, id: p._id })),
        refunds: refunds.map((r) => ({ ...r, id: r._id })),
        refundable: withStock && settled ? await refundable(await Payment.findById(settled._id), null) : undefined,
        stock_movements: withStock ? ledger.filter((m) => String(m.order_id) === String(o._id)).map((m) => ({ ...m, id: m._id })) : undefined,
      };
    })
  );
}

/** GET /api/admin/orders?section=new|preparing|ready|shipping|delivered|cancelled&payment=&method=&search=&page= */
export const listOrders = asyncHandler(async (req, res) => {
  await runOrderJobs(); // expire unpaid orders before showing the queue
  const { section = '', search = '', method = '', payment = '', status = '' } = req.query;
  const page = Math.max(1, Number(req.query.page) || 1), per = 15;
  const q = {};
  if (SECTIONS.includes(section)) q.status = { $in: ADMIN_SECTIONS[section] };
  if (ORDER_STATUSES.includes(status)) q.status = status;
  if (['delivery', 'pickup'].includes(method)) q.delivery_method = method;
  if (payment === 'awaiting') q.payment_status = { $in: ['unpaid', 'verifying', 'failed'] };
  else if (payment === 'cleared') q.$and = [{ $or: [{ payment_method: 'cod' }, { payment_status: 'paid' }] }];
  else if (PAYMENT_STATUSES.includes(payment)) q.payment_status = payment;
  if (req.query.flag === 'cancel_request') q['cancel_request.status'] = 'pending';
  if (req.query.flag === 'refunds') q._id = { $in: await Refund.distinct('order_id', { status: { $in: OPEN_REFUND } }) };
  if (req.query.flag === 'cod_collect') Object.assign(q, { payment_method: 'cod', payment_status: 'cod_pending', status: { $in: ['delivered', 'completed'] } });
  if (search) q.$or = [{ order_number: rx(search) }, { customer_name: rx(search) }, { customer_email: rx(search) }, { customer_phone: rx(search) }, { 'shipment.tracking_number': rx(search) }];
  const [rows, total, statusAgg, flags, openReturns, openRefunds] = await Promise.all([
    Order.find(q).sort({ created_at: section === 'new' ? 1 : -1 }).skip((page - 1) * per).limit(per),
    Order.countDocuments(q),
    Order.aggregate([{ $group: { _id: '$status', n: { $sum: 1 } } }]),
    Order.aggregate([
      {
        $group: {
          _id: null,
          awaiting_payment: { $sum: { $cond: [{ $and: [{ $eq: ['$status', 'pending'] }, { $in: ['$payment_status', ['unpaid', 'failed']] }] }, 1, 0] } },
          verifying: { $sum: { $cond: [{ $and: [{ $eq: ['$status', 'pending'] }, { $eq: ['$payment_status', 'verifying'] }] }, 1, 0] } },
          cancel_requests: { $sum: { $cond: [{ $eq: ['$cancel_request.status', 'pending'] }, 1, 0] } },
          cod_to_collect: { $sum: { $cond: [{ $and: [{ $eq: ['$payment_status', 'cod_pending'] }, { $in: ['$status', ['delivered', 'completed']] }] }, 1, 0] } },
        },
      },
    ]),
    ReturnRequest.countDocuments({ status: { $in: OPEN_RETURN_STATUSES } }),
    Refund.distinct('order_id', { status: { $in: OPEN_REFUND } }),
  ]);
  const byStatus = Object.fromEntries(ORDER_STATUSES.map((s) => [s, 0]));
  statusAgg.forEach((c) => { if (c._id in byStatus) byStatus[c._id] = c.n; });
  const sections = Object.fromEntries(SECTIONS.map((k) => [k, ADMIN_SECTIONS[k].reduce((n, s) => n + byStatus[s], 0)]));
  res.json({
    orders: await present(rows),
    total,
    page,
    pages: Math.max(1, Math.ceil(total / per)),
    counts: { all: Object.values(byStatus).reduce((a, b) => a + b, 0), ...sections, returns: openReturns, byStatus },
    flags: { awaiting_payment: 0, verifying: 0, cancel_requests: 0, cod_to_collect: 0, ...(flags[0] || {}), refunds_pending: openRefunds.length, _id: undefined },
  });
});

/** GET /api/admin/orders/:id – full record: customer, items + stock, payment, shipment, logs */
export const showOrder = asyncHandler(async (req, res) => {
  if (!mongoose.isValidObjectId(req.params.id)) return fail(res, 'Order not found', 404);
  const order = await Order.findById(req.params.id);
  if (!order) return fail(res, 'Order not found', 404);
  res.json((await present(order, { withStock: true }))[0]);
});

const bool = (v) => (v === undefined ? undefined : v === true || v === 'true');
const ACTIONS = {
  confirm: (id, a) => svc.confirmOrder(id, a),
  cancel: (id, a, b) => svc.sellerCancel(id, a, b.reason),
  payment: (id, a, b) => svc.verifyPayment(id, a, b.decision === 'verify', b.note),
  preparation: (id, a, b) => svc.updatePreparation(id, a, { inventory_verified: bool(b.inventory_verified), packed: bool(b.packed), note: b.note }),
  ready: (id, a) => svc.markReady(id, a),
  shipment: (id, a, b) => svc.arrangeShipment(id, a, b),
  ship: (id, a, b) => svc.markShipped(id, a, b),
  cod: (id, a, b) => svc.collectCod(id, a, b),
  tracking: (id, a, b) => svc.trackingUpdate(id, a, b),
  'cancel-request': (id, a, b) => svc.respondCancelRequest(id, a, b.decision === 'approve', b.note),
  refund: (id, a, b) => svc.refundAction(id, a, b.action, b),
};

/** POST /api/admin/orders/:id/:action – every fulfilment step (validated by the lifecycle service) */
export const orderAction = asyncHandler(async (req, res) => {
  const run = ACTIONS[req.params.action];
  if (!run) return fail(res, 'Unknown action', 404);
  if (!mongoose.isValidObjectId(req.params.id)) return fail(res, 'Order not found', 404);
  const result = await run(req.params.id, await svc.adminActor(req), req.body || {});
  res.json({ success: true, message: result.message, order: (await present(result.order, { withStock: true }))[0] });
});

/** GET /api/admin/refunds?status=open|<status>&search= – every refund record (cancellations, returns, adjustments) */
export const listRefunds = asyncHandler(async (req, res) => {
  const { status = 'open', search = '' } = req.query;
  const q = {};
  if (status === 'open') q.status = { $in: OPEN_REFUND };
  else if (REFUND_STATUSES.includes(status)) q.status = status;
  if (search) q.$or = [{ refund_number: rx(search) }, { order_number: rx(search) }, { customer_name: rx(search) }, { refund_reference: rx(search) }];
  const [rows, counts] = await Promise.all([Refund.find(q).sort({ updated_at: -1 }).limit(300).lean(), Refund.aggregate([{ $group: { _id: '$status', n: { $sum: 1 }, amount: { $sum: '$amount' } } }])]);
  const orders = await Order.find({ _id: { $in: rows.map((r) => r.order_id) } }, { order_number: 1, payment_method: 1, payment_status: 1, status: 1 }).lean();
  res.json({
    counts: Object.fromEntries(REFUND_STATUSES.map((s) => [s, counts.find((c) => c._id === s)?.n || 0])),
    refunds: rows.map((r) => {
      const o = orders.find((x) => String(x._id) === String(r.order_id));
      return { ...r, id: r._id, order: o ? { id: o._id, status: o.status, payment_method: o.payment_method, payment_status: o.payment_status } : null };
    }),
  });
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
    { $group: { _id: '$user_id', orders: { $sum: 1 }, spent: { $sum: { $cond: [{ $and: [{ $eq: ['$status', 'completed'] }, { $in: ['$payment_status', ['paid', 'partially_refunded']] }] }, '$total', 0] } }, last: { $max: '$created_at' } } },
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
  // same rule as revenue: only orders the customer received (confirmed) and paid
  const paid = orders.filter((o) => o.status === 'completed' && ['paid', 'partially_refunded'].includes(o.payment_status));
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
