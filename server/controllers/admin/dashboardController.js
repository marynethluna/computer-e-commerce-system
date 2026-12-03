/** Port of Project A Admin\DashboardController + ReportController (aggregations in Asia/Manila time). */
import Order from '../../models/Order.js';
import User from '../../models/User.js';
import Product from '../../models/Product.js';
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

/**
 * REVENUE RULE: money counts as revenue only when the customer has RECEIVED the order (officially confirmed:
 * "Order received" or the automatic confirmation → status `completed`) AND it is PAID (COD collected / online
 * payment verified). Completed refunds are deducted. Revenue is dated on the day the order was received.
 */
export const EARNED_MATCH = { status: 'completed', payment_status: { $in: ['paid', 'partially_refunded'] } };
const earnedPipeline = (range) => [
  { $match: EARNED_MATCH },
  { $addFields: { earned_at: { $ifNull: ['$received_at', { $ifNull: ['$completed_at', '$created_at'] }] } } },
  ...(range ? [{ $match: { earned_at: range } }] : []),
  { $lookup: { from: 'refunds', let: { oid: '$_id' }, pipeline: [{ $match: { $expr: { $eq: ['$order_id', '$$oid'] }, status: 'completed' } }, { $group: { _id: null, sum: { $sum: '$amount' } } }], as: 'rf' } },
  { $addFields: { net: { $max: [0, { $subtract: ['$total', { $ifNull: [{ $first: '$rf.sum' }, 0] }] }] } } },
];
/** Not yet revenue: open orders (not cancelled) that are not received+paid yet. */
const PENDING_MATCH = { status: { $ne: 'cancelled' }, $nor: [EARNED_MATCH], payment_status: { $nin: ['refunded', 'voided'] } };

/**
 * Breakdown of the orders PLACED in a period (same set as the "Orders placed" counter, so the parts always add up):
 *   completed – completed & paid (counted in revenue) · refunded – completed but fully refunded · open – everything else
 */
const placedBreakdown = (range) => [
  { $match: { created_at: range, status: { $ne: 'cancelled' } } },
  {
    $group: {
      _id: null,
      total: { $sum: 1 },
      completed: { $sum: { $cond: [{ $and: [{ $eq: ['$status', 'completed'] }, { $in: ['$payment_status', EARNED_MATCH.payment_status.$in] }] }, 1, 0] } },
      refunded: { $sum: { $cond: [{ $in: ['$payment_status', ['refunded', 'voided']] }, 1, 0] } },
    },
  },
];
const splitPlaced = (row) => {
  const total = row?.total || 0, completed = row?.completed || 0, refunded = row?.refunded || 0;
  return { completed, refunded, open: Math.max(0, total - completed - refunded) };
};

export const dashboard = asyncHandler(async (_req, res) => {
  const today = ymd(new Date());
  const todayRange = { $gte: startOf(today), $lte: endOf(today) };
  const [todayAgg, placedToday, pendingAgg, placedTodayAgg, customers, pendingReturns, statusAgg, methodAgg, feedback, recentOrders, lowStock, feedbackAvg] = await Promise.all([
    Order.aggregate([...earnedPipeline(todayRange), { $group: { _id: null, revenue: { $sum: '$net' }, orders: { $sum: 1 } } }]),
    Order.countDocuments({ created_at: todayRange, status: { $ne: 'cancelled' } }),
    Order.aggregate([{ $match: PENDING_MATCH }, { $group: { _id: null, amount: { $sum: '$total' }, orders: { $sum: 1 } } }]),
    Order.aggregate(placedBreakdown(todayRange)),
    User.countDocuments(),
    ReturnRequest.countDocuments({ status: { $in: OPEN_RETURN_STATUSES } }),
    Order.aggregate([{ $group: { _id: '$status', count: { $sum: 1 } } }]),
    Order.aggregate([...earnedPipeline(), { $group: { _id: '$delivery_method', count: { $sum: 1 }, revenue: { $sum: '$net' } } }]),
    Feedback.find().sort({ created_at: -1 }).limit(5),
    Order.find().sort({ created_at: -1 }).limit(6).select('order_number customer_name total status delivery_method created_at'),
    Product.find({ is_active: true, discontinued_at: null, stock: { $lte: LOW_STOCK } }).sort({ stock: 1 }).limit(6).select('name stock image category'),
    Feedback.aggregate([{ $group: { _id: null, avg: { $avg: '$rating' }, count: { $sum: 1 } } }]),
  ]);
  const byStatus = Object.fromEntries(STATUSES.map((s) => [s, 0]));
  statusAgg.forEach((s) => { if (s._id in byStatus) byStatus[s._id] = s.count; });
  const method = { delivery: { count: 0, revenue: 0 }, pickup: { count: 0, revenue: 0 } };
  methodAgg.forEach((m) => { if (m._id in method) method[m._id] = { count: m.count, revenue: m.revenue }; });
  res.json({
    kpis: { todayRevenue: todayAgg[0]?.revenue || 0, receivedToday: todayAgg[0]?.orders || 0, ordersToday: placedToday, placedToday: splitPlaced(placedTodayAgg[0]), pendingRevenue: pendingAgg[0]?.amount || 0, pendingOrders: pendingAgg[0]?.orders || 0, customers, pendingReturns },
    revenueRule: 'Revenue counts only orders the customer has received (confirmed) and paid, minus refunds.',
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
  const earned = earnedPipeline(range); // received + paid, dated by the receipt confirmation

  const [trend, placedAgg, growth, customersBefore, itemsAgg, methodAgg, products, summaryAgg, pendingAgg, placedSplitAgg] = await Promise.all([
    Order.aggregate([...earned, { $group: { _id: { $dateToString: { format: fmt, date: '$earned_at', timezone: TZ } }, revenue: { $sum: '$net' }, received: { $sum: 1 } } }, { $sort: { _id: 1 } }]),
    Order.aggregate([...placedBreakdown(range).slice(0, 1), { $group: { ...placedBreakdown(range)[1].$group, _id: { $dateToString: { format: fmt, date: '$created_at', timezone: TZ } }, orders: { $sum: 1 } } }]),
    User.aggregate([{ $match: { created_at: range } }, { $group: { _id: { $dateToString: { format: fmt, date: '$created_at', timezone: TZ } }, count: { $sum: 1 } } }, { $sort: { _id: 1 } }]),
    User.countDocuments({ created_at: { $lt: startOf(from) } }),
    Order.aggregate([...earned, { $unwind: '$items' }, { $group: { _id: '$items.product_id', name: { $first: '$items.product_name' }, qty: { $sum: '$items.quantity' }, revenue: { $sum: { $multiply: ['$items.price', '$items.quantity'] } } } }]),
    Order.aggregate([...earned, { $group: { _id: '$delivery_method', count: { $sum: 1 }, revenue: { $sum: '$net' } } }]),
    Product.find().select('name category is_active stock').lean(),
    Order.aggregate([...earned, { $group: { _id: null, revenue: { $sum: '$net' }, orders: { $sum: 1 } } }]),
    Order.aggregate([{ $match: { ...PENDING_MATCH, created_at: range } }, { $group: { _id: null, amount: { $sum: '$total' }, orders: { $sum: 1 } } }]),
    Order.aggregate(placedBreakdown(range)),
  ]);
  const pMapPlaced = Object.fromEntries(placedAgg.map((t) => [t._id, t]));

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
    const placed = splitPlaced(pMapPlaced[k]);
    return {
      label: k, revenue: tMap[k]?.revenue || 0, received: tMap[k]?.received || 0, orders: pMapPlaced[k]?.orders || 0,
      placedCompleted: placed.completed, placedOpen: placed.open, placedRefunded: placed.refunded, // adds up to `orders`
      newCustomers: gMap[k] || 0, totalCustomers: running,
    };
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
  const revenue = summaryAgg[0]?.revenue || 0, received = summaryAgg[0]?.orders || 0;
  const orders = placedAgg.reduce((n, t) => n + t.orders, 0);
  res.json({
    from, to, unit,
    revenueRule: 'Revenue = orders the customer received (confirmed) and paid, minus refunds, dated on the receipt day.',
    // receivedOrders = orders received & paid IN the period (by receipt date – may include orders placed earlier);
    // placed = what happened to the orders placed in the period (adds up to `orders`)
    summary: { revenue, orders, receivedOrders: received, placed: splitPlaced(placedSplitAgg[0]), pendingRevenue: pendingAgg[0]?.amount || 0, pendingOrders: pendingAgg[0]?.orders || 0, avgOrderValue: received ? revenue / received : 0, newCustomers: growth.reduce((s, g) => s + g.count, 0), itemsSold: itemsAgg.reduce((s, i) => s + i.qty, 0) },
    series,
    bestSellers,
    salesByCategory: Object.values(cat).sort((a, b) => b.revenue - a.revenue),
    deliveryVsPickup: method,
    lowSelling,
  });
});
