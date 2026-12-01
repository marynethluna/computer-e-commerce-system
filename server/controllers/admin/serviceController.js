/**
 * Customer service & content modules – ports Project A Admin\ReviewController, NotificationController,
 * TicketController, ReturnController, LiveChatController, FeedbackController and FaqController.
 */
import Review from '../../models/Review.js';
import Product from '../../models/Product.js';
import Notification from '../../models/Notification.js';
import Ticket, { TICKET_STATUSES } from '../../models/Ticket.js';
import ReturnRequest, { RETURN_STATUSES } from '../../models/ReturnRequest.js';
import Refund from '../../models/Refund.js';
import ChatMessage from '../../models/ChatMessage.js';
import Feedback from '../../models/Feedback.js';
import Faq from '../../models/Faq.js';
import { asyncHandler } from '../../helpers/asyncHandler.js';
import { refreshProductRating } from '../reviewController.js';
import Order from '../../models/Order.js';
import { OPEN_RETURN_STATUSES } from '../../services/returnLifecycle.js';
import { returnAction as returnFlow } from '../../services/returnService.js';
import { adminActor } from '../../services/orderService.js';

const fail = (res, message, status = 422) => res.status(status).json({ success: false, message });
const rx = (s) => new RegExp(String(s).replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'i');
const text = (v, max) => String(v ?? '').trim().slice(0, max);

/* ───────────── Reviews ───────────── */
export const listReviews = asyncHandler(async (req, res) => {
  const { rating = '', replied = '', search = '' } = req.query;
  const q = {};
  if (rating) q.rating = Number(rating);
  if (replied === 'yes') q.admin_reply = { $nin: ['', null] };
  if (replied === 'no') q.admin_reply = { $in: ['', null] };
  if (search) q.$or = [{ review: rx(search) }, { reviewer_name: rx(search) }];
  const rows = await Review.find(q).sort({ created_at: -1 }).limit(300).lean();
  const products = await Product.find({ _id: { $in: [...new Set(rows.map((r) => r.product_id))] } }).select('name image').lean();
  const pMap = Object.fromEntries(products.map((p) => [p._id, p]));
  const all = await Review.aggregate([{ $group: { _id: null, avg: { $avg: '$rating' }, n: { $sum: 1 }, unreplied: { $sum: { $cond: [{ $eq: [{ $ifNull: ['$admin_reply', ''] }, ''] }, 1, 0] } } } }]);
  res.json({
    summary: { average: Math.round((all[0]?.avg || 0) * 10) / 10, count: all[0]?.n || 0, unreplied: all[0]?.unreplied || 0 },
    reviews: rows.map((r) => ({ id: r._id, product_id: r.product_id, product_name: pMap[r.product_id]?.name || `Product #${r.product_id}`, product_image: pMap[r.product_id]?.image || '', rating: r.rating, review: r.review, reviewer_name: r.reviewer_name, admin_reply: r.admin_reply || '', replied_at: r.replied_at, created_at: r.created_at })),
  });
});
export const replyReview = asyncHandler(async (req, res) => {
  const reply = text(req.body?.admin_reply, 1000);
  const r = await Review.findByIdAndUpdate(req.params.id, { admin_reply: reply, replied_at: reply ? new Date() : null }, { new: true });
  if (!r) return fail(res, 'Review not found', 404);
  res.json({ success: true, message: reply ? 'Reply posted on the product page.' : 'Reply removed.' });
});
export const deleteReview = asyncHandler(async (req, res) => {
  const r = await Review.findByIdAndDelete(req.params.id);
  if (!r) return fail(res, 'Review not found', 404);
  await refreshProductRating(r.product_id);
  res.json({ success: true, message: 'Review deleted and product rating recalculated.' });
});

/* ───────────── Notifications ───────────── */
export const listNotifications = asyncHandler(async (req, res) => {
  // ?filter=unread, or ?filter=<type> / ?type=<type> (order, ticket, return, chat, feedback…)
  const NOTIFY_TYPES = ['order', 'payment', 'ticket', 'return', 'review', 'feedback', 'chat', 'stock', 'customer'];
  const f = String(req.query.filter || req.query.type || '');
  const ADMIN = { audience: { $ne: 'customer' } };
  const q = { ...ADMIN, ...(f === 'unread' ? { is_read: false } : NOTIFY_TYPES.includes(f) ? { type: f } : {}) };
  const [rows, unread] = await Promise.all([Notification.find(q).sort({ created_at: -1 }).limit(Number(req.query.limit) || 100), Notification.countDocuments({ ...ADMIN, is_read: false })]);
  res.json({ unread, notifications: rows });
});
export const readNotification = asyncHandler(async (req, res) => {
  await Notification.updateOne({ _id: req.params.id, audience: { $ne: 'customer' } }, { is_read: true });
  res.json({ success: true });
});
export const readAllNotifications = asyncHandler(async (_req, res) => {
  await Notification.updateMany({ audience: { $ne: 'customer' }, is_read: false }, { is_read: true });
  res.json({ success: true, message: 'All notifications marked as read.' });
});
export const deleteNotification = asyncHandler(async (req, res) => {
  await Notification.deleteOne({ _id: req.params.id, audience: { $ne: 'customer' } });
  res.json({ success: true, message: 'Notification deleted.' });
});

/* ───────────── Tickets ───────────── */
export const listTickets = asyncHandler(async (req, res) => {
  const { status = '', search = '' } = req.query;
  const q = {};
  if (TICKET_STATUSES.includes(status)) q.status = status;
  if (search) q.$or = [{ ticket_number: rx(search) }, { subject: rx(search) }, { customer_name: rx(search) }, { customer_email: rx(search) }, { order_number: rx(search) }];
  const [rows, counts] = await Promise.all([Ticket.find(q).sort({ updated_at: -1 }).limit(300).select('-replies'), Ticket.aggregate([{ $group: { _id: '$status', n: { $sum: 1 } } }])]);
  res.json({ counts: Object.fromEntries(TICKET_STATUSES.map((s) => [s, counts.find((c) => c._id === s)?.n || 0])), tickets: rows });
});
export const showTicket = asyncHandler(async (req, res) => {
  const t = await Ticket.findById(req.params.id);
  if (!t) return fail(res, 'Ticket not found', 404);
  res.json(t);
});
export const replyTicket = asyncHandler(async (req, res) => {
  const t = await Ticket.findById(req.params.id);
  if (!t) return fail(res, 'Ticket not found', 404);
  const message = text(req.body?.message, 2000);
  if (message.length < 2) return fail(res, 'Please write a reply.');
  t.replies.push({ sender_type: 'admin', message });
  if (t.status === 'open') t.status = 'in_progress';
  if (TICKET_STATUSES.includes(req.body?.status)) t.status = req.body.status;
  await t.save();
  res.json({ success: true, message: 'Reply sent to the customer.', ticket: t });
});
export const ticketStatus = asyncHandler(async (req, res) => {
  if (!TICKET_STATUSES.includes(req.body?.status)) return fail(res, 'Invalid status.');
  const t = await Ticket.findByIdAndUpdate(req.params.id, { status: req.body.status }, { new: true });
  if (!t) return fail(res, 'Ticket not found', 404);
  res.json({ success: true, message: `Ticket marked ${req.body.status.replace('_', ' ')}.`, ticket: t });
});

/* ───────────── Returns & refunds ───────────── */
export const listReturns = asyncHandler(async (req, res) => {
  const { status = '', search = '' } = req.query;
  const q = {};
  if (RETURN_STATUSES.includes(status)) q.status = status;
  if (status === 'open') q.status = { $in: OPEN_RETURN_STATUSES };
  if (search) q.$or = [{ request_number: rx(search) }, { order_number: rx(search) }, { customer_name: rx(search) }, { product_name: rx(search) }];
  const [rows, counts] = await Promise.all([ReturnRequest.find(q).sort({ updated_at: -1 }).limit(300).lean(), ReturnRequest.aggregate([{ $group: { _id: '$status', n: { $sum: 1 } } }])]);
  const [orders, refundRows] = await Promise.all([
    Order.find({ order_number: { $in: [...new Set(rows.map((r) => r.order_number))] } }, { order_number: 1, items: 1, payment_method: 1, payment_status: 1, delivered_at: 1, total: 1 }).lean(),
    Refund.find({ _id: { $in: rows.map((r) => r.refund_id).filter(Boolean) } }).lean(),
  ]);
  res.json({
    counts: Object.fromEntries(RETURN_STATUSES.map((s) => [s, counts.find((c) => c._id === s)?.n || 0])),
    requests: rows.map((r) => {
      const o = orders.find((x) => x.order_number === r.order_number);
      const it = o?.items.find((i) => i.product_id === r.product_id && (i.sku || '') === (r.sku || ''));
      const refund = refundRows.find((x) => String(x._id) === String(r.refund_id));
      return { ...r, id: r._id, image: it?.image || '', price: it?.price || 0, line_total: it ? it.price * Math.min(r.quantity || 1, it.quantity) : 0, payment_method: o?.payment_method || '', payment_status: o?.payment_status || '', delivered_at: o?.delivered_at || null, refund: refund ? { ...refund, id: refund._id } : null };
    }),
  });
});
/** POST /api/admin/returns/:id/:action – review | request_info | approve | reject | receive | refund_start | refund_complete | complete */
export const returnAction = asyncHandler(async (req, res) => {
  const { request, message } = await returnFlow(req.params.id, await adminActor(req), req.params.action, req.body || {});
  res.json({ success: true, message, request });
});

/* ───────────── Live chat ───────────── */
export const chatConversations = asyncHandler(async (_req, res) => {
  const rows = await ChatMessage.aggregate([
    { $sort: { created_at: 1 } },
    { $group: { _id: '$chat_key', customer_name: { $last: '$customer_name' }, user_id: { $last: '$user_id' }, last_message: { $last: '$message' }, last_sender: { $last: '$sender' }, last_at: { $last: '$created_at' }, count: { $sum: 1 }, unread: { $sum: { $cond: [{ $and: [{ $eq: ['$sender', 'customer'] }, { $eq: ['$read_by_admin', false] }] }, 1, 0] } } } },
    { $sort: { last_at: -1 } },
  ]);
  res.json(rows.map((r) => ({ chat_key: r._id, customer_name: r.customer_name, is_guest: !r.user_id, last_message: r.last_message, last_sender: r.last_sender, last_at: r.last_at, count: r.count, unread: r.unread })));
});
export const chatThread = asyncHandler(async (req, res) => {
  const key = String(req.params.key);
  const q = { chat_key: key };
  if (req.query.after) q.created_at = { $gt: new Date(String(req.query.after)) };
  const messages = await ChatMessage.find(q).sort({ created_at: 1 }).limit(300);
  await ChatMessage.updateMany({ chat_key: key, sender: 'customer', read_by_admin: false }, { read_by_admin: true });
  res.json({ chat_key: key, messages });
});
export const chatReply = asyncHandler(async (req, res) => {
  const key = String(req.params.key);
  const message = text(req.body?.message, 1000);
  if (!message) return fail(res, 'Please type a message.');
  const last = await ChatMessage.findOne({ chat_key: key }).sort({ created_at: -1 }).lean();
  if (!last) return fail(res, 'Conversation not found', 404);
  const msg = await ChatMessage.create({ chat_key: key, user_id: last.user_id, customer_name: last.customer_name, sender: 'admin', message, read_by_admin: true });
  res.status(201).json({ success: true, message: msg });
});
export const chatDelete = asyncHandler(async (req, res) => {
  await ChatMessage.deleteMany({ chat_key: String(req.params.key) });
  res.json({ success: true, message: 'Conversation deleted.' });
});

/* ───────────── Feedback ───────────── */
export const listFeedback = asyncHandler(async (req, res) => {
  const q = {};
  if (req.query.rating) q.rating = Number(req.query.rating);
  if (req.query.subject) q.subject = req.query.subject;
  if (req.query.search) q.$or = [{ name: rx(req.query.search) }, { email: rx(req.query.search) }, { comments: rx(req.query.search) }];
  const [rows, agg] = await Promise.all([Feedback.find(q).sort({ created_at: -1 }).limit(300), Feedback.aggregate([{ $group: { _id: '$rating', n: { $sum: 1 } } }])]);
  const count = agg.reduce((s, a) => s + a.n, 0);
  res.json({ summary: { count, average: count ? Math.round((agg.reduce((s, a) => s + a._id * a.n, 0) / count) * 10) / 10 : 0, breakdown: Object.fromEntries([5, 4, 3, 2, 1].map((n) => [n, agg.find((a) => a._id === n)?.n || 0])) }, feedback: rows });
});
export const deleteFeedback = asyncHandler(async (req, res) => {
  await Feedback.deleteOne({ _id: req.params.id });
  res.json({ success: true, message: 'Feedback deleted.' });
});

/* ───────────── FAQs ───────────── */
function readFaq(b) {
  const question = text(b.question, 300), answer = text(b.answer, 3000), category = text(b.category, 50) || 'General';
  if (question.length < 8) return [null, 'Question must be at least 8 characters.'];
  if (answer.length < 10) return [null, 'Answer must be at least 10 characters.'];
  return [{ question, answer, category, sort_order: Number(b.sort_order) || 0 }, null];
}
export const listFaqs = asyncHandler(async (_req, res) => res.json(await Faq.find().sort({ category: 1, sort_order: 1, created_at: 1 })));
export const createFaq = asyncHandler(async (req, res) => {
  const [d, err] = readFaq(req.body || {});
  if (err) return fail(res, err);
  res.status(201).json({ success: true, message: 'FAQ added.', faq: await Faq.create(d) });
});
export const updateFaq = asyncHandler(async (req, res) => {
  const [d, err] = readFaq(req.body || {});
  if (err) return fail(res, err);
  const faq = await Faq.findByIdAndUpdate(req.params.id, d, { new: true });
  if (!faq) return fail(res, 'FAQ not found', 404);
  res.json({ success: true, message: 'FAQ updated.', faq });
});
export const deleteFaq = asyncHandler(async (req, res) => {
  await Faq.deleteOne({ _id: req.params.id });
  res.json({ success: true, message: 'FAQ deleted.' });
});
