/** Port of Project A Admin\DashboardController + ReportController (aggregations in Asia/Manila time). */
import Order from '../../models/Order.js';
import User from '../../models/User.js';
import Product from '../../models/Product.js';
import Ticket from '../../models/Ticket.js';
import ReturnRequest from '../../models/ReturnRequest.js';
import Feedback from '../../models/Feedback.js';
import { asyncHandler } from '../../helpers/asyncHandler.js';
import { ORDER_STATUSES as STATUSES } from '../../services/orderLifecycle.js';
import { OPEN_RETURN_STATUSES } from '../../services/returnLifecycle.js';

export const TZ = 'Asia/Manila';
export const LOW_STOCK = 5;
const ymd = (d) => new Intl.DateTimeFormat('en-CA', { timeZone: TZ, year: 'numeric', month: '2-digit', day: '2-digit' }).format(d);
const startOf = (s) => new Date(`${s}T00:00:00+08:00`);
const endOf = (s) => new Date(`${s}T23:59:59.999+08:00`);

export const dashboard = asyncHandler(async (_req, res) => {
  const today = ymd(new Date());
  const [todayAgg, customers, openTickets, pendingReturns, statusAgg, methodAgg, feedback, recentOrders, lowStock, feedbackAvg] = await Promise.all([
    Order.aggregate([{ $match: { created_at: { $gte: startOf(today), $lte: endOf(today) }, status: { $ne: 'cancelled' } } }, { $group: { _id: null, revenue: { $sum: '$total' }, orders: { $sum: 1 } } }]),
    User.countDocuments(),
    Ticket.countDocuments({ status: { $in: ['open', 'in_progress'] } }),
    ReturnRequest.countDocuments({ status: { $in: OPEN_RETURN_STATUSES } }),
    Order.aggregate([{ $group: { _id: '$status', count: { $sum: 1 } } }]),
    Order.aggregate([{ $match: { status: { $ne: 'cancelled' } } }, { $group: { _id: '$delivery_method', count: { $sum: 1 }, revenue: { $sum: '$total' } } }]),
    Feedback.find().sort({ created_at: -1 }).limit(5),
    Order.find().sort({ created_at: -1 }).limit(6).select('order_number customer_name total status delivery_method created_at'),
    Product.find({ is_active: true, stock: { $lte: LOW_STOCK } }).sort({ stock: 1 }).limit(6).select('name stock image category'),
    Feedback.aggregate([{ $group: { _id: null, avg: { $avg: '$rating' }, count: { $sum: 1 } } }]),
  ]);
  const byStatus = Object.fromEntries(STATUSES.map((s) => [s, 0]));
  statusAgg.forEach((s) => { if (s._id in byStatus) byStatus[s._id] = s.count; });
  const method = { delivery: { count: 0, revenue: 0 }, pickup: { count: 0, revenue: 0 } };
  methodAgg.forEach((m) => { if (m._id in method) method[m._id] = { count: m.count, revenue: m.revenue }; });
  res.json({
    kpis: { todayRevenue: todayAgg[0]?.revenue || 0, ordersToday: todayAgg[0]?.orders || 0, customers, openTickets, pendingReturns },
    byStatus,
    deliveryVsPickup: method,
    latestFeedback: feedback,
    feedbackSummary: { average: Math.round((feedbackAvg[0]?.avg || 0) * 10) / 10, count: feedbackAvg[0]?.count || 0 },
    recentOrders,
    lowStock: lowStock.map((p) => p.toJSON()),
  });
});

/** GET /api/admin/reports?from=YYYY-MM-DD&to=YYYY-MM-DD */
export const reports = asyncHandler(async (req, res) => {
  const to = /^\d{4}-\d{2}-\d{2}$/.test(req.query.to) ? req.query.to : ymd(new Date());
  const from = /^\d{4}-\d{2}-\d{2}$/.test(req.query.from) ? req.query.from : ymd(new Date(Date.now() - 29 * 864e5));
  if (startOf(from) > endOf(to)) return res.status(422).json({ success: false, message: '“From” must be before “To”.' });
  const spanDays = Math.round((startOf(to) - startOf(from)) / 864e5) + 1;
  const unit = spanDays > 92 ? 'month' : 'day';
  const fmt = unit === 'month' ? '%Y-%m' : '%Y-%m-%d';
  const range = { $gte: startOf(from), $lte: endOf(to) };
  const paid = { created_at: range, status: { $ne: 'cancelled' } };

  const [trend, growth, customersBefore, itemsAgg, methodAgg, products, summaryAgg] = await Promise.all([
    Order.aggregate([{ $match: paid }, { $group: { _id: { $dateToString: { format: fmt, date: '$created_at', timezone: TZ } }, revenue: { $sum: '$total' }, orders: { $sum: 1 } } }, { $sort: { _id: 1 } }]),
    User.aggregate([{ $match: { created_at: range } }, { $group: { _id: { $dateToString: { format: fmt, date: '$created_at', timezone: TZ } }, count: { $sum: 1 } } }, { $sort: { _id: 1 } }]),
    User.countDocuments({ created_at: { $lt: startOf(from) } }),
    Order.aggregate([{ $match: paid }, { $unwind: '$items' }, { $group: { _id: '$items.product_id', name: { $first: '$items.product_name' }, qty: { $sum: '$items.quantity' }, revenue: { $sum: { $multiply: ['$items.price', '$items.quantity'] } } } }]),
    Order.aggregate([{ $match: paid }, { $group: { _id: '$delivery_method', count: { $sum: 1 }, revenue: { $sum: '$total' } } }]),
    Product.find().select('name category is_active stock').lean(),
    Order.aggregate([{ $match: paid }, { $group: { _id: null, revenue: { $sum: '$total' }, orders: { $sum: 1 } } }]),
  ]);

  // Continuous buckets so charts have no gaps
  const buckets = [];
  for (let d = startOf(from); d <= endOf(to); d = new Date(d.getTime() + 864e5)) {
    const key = unit === 'month' ? ymd(d).slice(0, 7) : ymd(d);
    if (buckets[buckets.length - 1] !== key) buckets.push(key);
  }
  const tMap = Object.fromEntries(trend.map((t) => [t._id, t]));
  const gMap = Object.fromEntries(growth.map((g) => [g._id, g.count]));
  let running = customersBefore;
  const series = buckets.map((k) => {
    running += gMap[k] || 0;
    return { label: k, revenue: tMap[k]?.revenue || 0, orders: tMap[k]?.orders || 0, newCustomers: gMap[k] || 0, totalCustomers: running };
  });

  const pMap = Object.fromEntries(products.map((p) => [p._id, p]));
  const sold = Object.fromEntries(itemsAgg.map((i) => [i._id, i]));
  const bestSellers = [...itemsAgg].sort((a, b) => b.qty - a.qty || b.revenue - a.revenue).slice(0, 10).map((i) => ({ id: i._id, name: i.name, qty: i.qty, revenue: i.revenue }));
  const cat = {};
  itemsAgg.forEach((i) => {
    const c = pMap[i._id]?.category || 'Other';
    cat[c] = cat[c] || { category: c, revenue: 0, qty: 0 };
    cat[c].revenue += i.revenue;
    cat[c].qty += i.qty;
  });
  const lowSelling = products
    .filter((p) => p.is_active)
    .map((p) => ({ id: p._id, name: p.name, category: p.category, stock: p.stock, qty: sold[p._id]?.qty || 0, revenue: sold[p._id]?.revenue || 0 }))
    .sort((a, b) => a.qty - b.qty || a.revenue - b.revenue || a.name.localeCompare(b.name))
    .slice(0, 10);
  const method = ['delivery', 'pickup'].map((m) => {
    const r = methodAgg.find((x) => x._id === m);
    return { label: m === 'pickup' ? 'Store pick-up' : 'Delivery', count: r?.count || 0, revenue: r?.revenue || 0 };
  });
  const revenue = summaryAgg[0]?.revenue || 0, orders = summaryAgg[0]?.orders || 0;
  res.json({
    from, to, unit,
    summary: { revenue, orders, avgOrderValue: orders ? revenue / orders : 0, newCustomers: growth.reduce((s, g) => s + g.count, 0), itemsSold: itemsAgg.reduce((s, i) => s + i.qty, 0) },
    series,
    bestSellers,
    salesByCategory: Object.values(cat).sort((a, b) => b.revenue - a.revenue),
    deliveryVsPickup: method,
    lowSelling,
  });
});
