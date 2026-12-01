/**
 * Customer support API – ports Project A ReturnController, SupportController@feedback,
 * ChatController and the public FAQ list.
 */
import crypto from 'node:crypto';
import ReturnRequest, { RETURN_REASONS } from '../models/ReturnRequest.js';
import Refund from '../models/Refund.js';
import { refundView } from '../services/orderService.js';
import { OPEN_RETURN_STATUSES } from '../services/returnLifecycle.js';
import { returnWindow } from '../services/orderLifecycle.js';
import { returnAction, savePhotos } from '../services/returnService.js';
import { settings } from '../config/settings.js';
import Feedback, { FEEDBACK_SUBJECTS } from '../models/Feedback.js';
import ChatMessage from '../models/ChatMessage.js';
import Faq from '../models/Faq.js';
import Order from '../models/Order.js';
import User from '../models/User.js';
import { asyncHandler } from '../helpers/asyncHandler.js';
import { saveDataUrl, saveChatFiles, removeUpload } from '../helpers/uploads.js';
import { notifyAdmin, notifyCustomer, refNumber } from '../helpers/notify.js';
import { isValidEmail } from '../services/passwordRules.js';

const fail = (res, message, status = 422) => res.status(status).json({ success: false, message });
const RETURN_CONDITIONS = ['Unopened', 'Opened – like new', 'Used', 'Damaged'];
const str = (v, max = 5000) => String(v ?? '').trim().slice(0, max);

async function currentUser(req) {
  if (!req.session?.user_id) return null;
  return User.findById(req.session.user_id).lean();
}
const fullName = (u) => [u?.first_name, u?.last_name].filter(Boolean).join(' ');

/* ───────────── FAQs (public) ───────────── */
export const listFaqs = asyncHandler(async (_req, res) => {
  res.json(await Faq.find().sort({ category: 1, sort_order: 1, created_at: 1 }).lean().then((r) => r.map((f) => ({ ...f, id: f._id }))));
});

/* ───────────── Returns & refunds (My Purchases → Returns) ───────────── */
const openReturnFor = (uid, orderNumber) => ReturnRequest.find({ user_id: uid, order_number: orderNumber, status: { $in: OPEN_RETURN_STATUSES } }, { product_id: 1 }).lean();

/** GET /api/returns/eligible – delivered orders still inside the return period, with items that have no open request */
export const returnEligible = asyncHandler(async (req, res) => {
  const uid = req.session.user_id;
  const windowDays = settings.returnWindowDays;
  const orders = await Order.find({ user_id: uid, status: 'completed' }).sort({ created_at: -1 }).lean();
  const open = await ReturnRequest.find({ user_id: uid, status: { $in: OPEN_RETURN_STATUSES } }, { order_number: 1, product_id: 1 }).lean();
  const eligible = orders
    .map((o) => ({ o, w: returnWindow(o, windowDays) }))
    .filter(({ w }) => w.eligible)
    .map(({ o, w }) => ({
      order_number: o.order_number,
      created_at: o.created_at,
      delivered_at: o.delivered_at,
      return_until: w.until,
      items: o.items
        .filter((i) => !open.some((r) => r.order_number === o.order_number && r.product_id === i.product_id))
        .map((i) => ({ product_id: i.product_id, product_name: i.product_name, image: i.image, price: i.price, quantity: i.quantity })),
    }))
    .filter((o) => o.items.length);
  res.json({ windowDays, reasons: RETURN_REASONS, conditions: RETURN_CONDITIONS, orders: eligible });
});

/** GET /api/returns – the customer's requests with seller responses, instructions and history */
export const listReturns = asyncHandler(async (req, res) => {
  const rows = await ReturnRequest.find({ user_id: req.session.user_id }).sort({ created_at: -1 }).lean();
  const [orders, refundRows] = await Promise.all([
    Order.find({ user_id: req.session.user_id, order_number: { $in: [...new Set(rows.map((r) => r.order_number))] } }, { order_number: 1, items: 1 }).lean(),
    Refund.find({ _id: { $in: rows.map((r) => r.refund_id).filter(Boolean) } }).lean(),
  ]);
  res.json(
    rows.map((r) => {
      const item = orders.find((o) => o.order_number === r.order_number)?.items.find((i) => i.product_id === r.product_id);
      const refund = refundRows.find((x) => String(x._id) === String(r.refund_id));
      return { ...r, id: r._id, image: item?.image || '', price: item?.price || 0, refund: refund ? refundView(refund) : null, history: (r.history || []).map((h) => ({ ...h, actor_name: h.actor_type === 'admin' ? 'HEXORA TECH' : h.actor_name })) };
    })
  );
});

/** POST /api/returns { order_number, product_id, quantity, request_type, reason_category, reason, product_condition, photos[] } */
export const createReturn = asyncHandler(async (req, res) => {
  const b = req.body || {};
  const uid = req.session.user_id;
  const order = await Order.findOne({ order_number: str(b.order_number, 40), user_id: uid });
  if (!order) return fail(res, 'Please choose one of your orders.');
  const w = returnWindow(order, settings.returnWindowDays);
  if (!w.eligible) return fail(res, `${w.reason} For defects after that, message us on live chat about a warranty claim.`);
  const item = order.items.find((i) => i.product_id === Number(b.product_id));
  if (!item) return fail(res, 'Please choose the product you want to return.');
  const quantity = Math.trunc(Number(b.quantity || 1));
  if (!(quantity >= 1 && quantity <= item.quantity)) return fail(res, `Quantity must be between 1 and ${item.quantity}.`);
  if (!['return', 'refund', 'replacement'].includes(b.request_type)) return fail(res, 'Please choose what you would like: refund, return or replacement.');
  if (!RETURN_REASONS.includes(b.reason_category)) return fail(res, 'Please choose a reason.');
  const reason = str(b.reason, 2000);
  if (reason.length < 15) return fail(res, 'Please describe the problem (at least 15 characters).');
  const condition = RETURN_CONDITIONS.includes(b.product_condition) ? b.product_condition : RETURN_CONDITIONS[1];
  const photosIn = [].concat(b.photos || (b.photo ? [b.photo] : [])).filter(Boolean);
  if (photosIn.length < 1) return fail(res, 'Please add at least one photo of the item (and the damage, if any).');
  if ((await openReturnFor(uid, order.order_number)).some((r) => r.product_id === item.product_id)) return fail(res, 'You already have an open request for this product.', 409);
  const photos = await savePhotos(photosIn, 4);
  const user = await currentUser(req);
  const rr = await ReturnRequest.create({
    request_number: refNumber('RMA'),
    user_id: user._id,
    customer_name: fullName(user),
    customer_email: user.email,
    order_id: order._id,
    order_number: order.order_number,
    product_id: item.product_id,
    product_name: item.product_name,
    quantity,
    purchase_date: order.created_at,
    request_type: b.request_type,
    reason_category: b.reason_category,
    reason,
    product_condition: condition,
    photos,
    status: 'submitted',
    submitted_at: new Date(),
    order_received_at: order.received_at || order.completed_at || null,
    return_deadline: w.until,
    history: [{ status: 'submitted', action: 'submit', note: `${b.reason_category} · ${quantity} pc(s)`, actor_type: 'customer', actor_name: fullName(user) }],
  });
  await Order.updateOne({ _id: order._id }, { $push: { activity: { action: 'return_submit', message: `${rr.request_number}: ${rr.request_type} requested for ${item.product_name} (${rr.reason_category})`, at: new Date(), actor_type: 'customer', actor_name: fullName(user) } } });
  await notifyAdmin('return', `New ${rr.request_type} request ${rr.request_number}`, `${item.product_name} – ${rr.reason_category}`, { customer_name: rr.customer_name, link: `/admin/returns?search=${rr.request_number}` });
  await notifyCustomer(user._id, 'return', `Return ${rr.request_number} submitted`, 'We will review your request within 1–2 business days.', '/account/orders?tab=returns');
  res.status(201).json({ success: true, message: `Request ${rr.request_number} submitted. We'll review it within 1–2 business days.`, request: rr });
});

/** POST /api/returns/:id/ship { courier, tracking_number } and /respond { message, photos[] } – customer steps */
export const returnStep = (action) =>
  asyncHandler(async (req, res) => {
    const user = await currentUser(req);
    const { request, message } = await returnAction(req.params.id, { type: 'customer', id: user._id, name: fullName(user) }, action, req.body || {}, { userId: user._id });
    res.json({ success: true, message: action === 'ship' ? 'Return shipment saved. We will confirm once the item arrives.' : 'Thanks – your reply was sent to the store.', request, detail: message });
  });

/* ───────────── Feedback (guests allowed) ───────────── */
export const feedbackOptions = (_req, res) => res.json({ subjects: FEEDBACK_SUBJECTS });

export const createFeedback = asyncHandler(async (req, res) => {
  const b = req.body || {};
  const user = await currentUser(req);
  const name = str(b.name, 100) || fullName(user);
  const email = (str(b.email, 150) || user?.email || '').toLowerCase();
  const rating = Number(b.rating);
  const comments = str(b.comments, 2000);
  if (!/^[\p{L}\s\-.']{2,100}$/u.test(name)) return fail(res, 'Please enter your full name (letters only).');
  if (!isValidEmail(email)) return fail(res, 'Please enter a valid email address, e.g. name@example.com.');
  if (!FEEDBACK_SUBJECTS.includes(b.subject)) return fail(res, 'Please choose a subject.');
  if (!Number.isInteger(rating) || rating < 1 || rating > 5) return fail(res, 'Please rate your experience from 1 to 5 stars.');
  if (comments.length < 10) return fail(res, 'Please write at least 10 characters of feedback.');
  const fb = await Feedback.create({ user_id: user?._id || null, name, email, subject: b.subject, rating, comments });
  await notifyAdmin('feedback', `New ${rating}-star feedback`, `${b.subject}: ${comments.slice(0, 100)}`, { customer_name: name, link: '/admin/feedback' });
  res.status(201).json({ success: true, message: 'Thank you! Your feedback helps us improve HEXORA TECH.', feedback: fb });
});

/* ───────────── Live chat (customer side) ───────────── */
function chatIdentity(req) {
  if (req.session.user_id) return { key: `u:${req.session.user_id}`, user_id: req.session.user_id, name: [req.session.first_name, req.session.last_name].filter(Boolean).join(' ') || 'Customer' };
  if (!req.session.chat_key) req.session.chat_key = `g:${crypto.randomBytes(8).toString('hex')}`;
  return { key: req.session.chat_key, user_id: null, name: req.session.chat_name || 'Guest' };
}
const SUPPORT_HOURS = 'Our specialists are online daily from 9:00 AM to 8:00 PM.';

/** GET /api/chat?after=<iso> */
export const chatMessages = asyncHandler(async (req, res) => {
  const id = chatIdentity(req);
  const q = { chat_key: id.key };
  if (req.query.after) q.created_at = { $gt: new Date(String(req.query.after)) };
  const messages = await ChatMessage.find(q).sort({ created_at: 1 }).limit(200);
  res.json({ chat_key: id.key, name: id.name, isGuest: !id.user_id, messages });
});

/** POST /api/chat { message, name?, attachments?: [{ data: dataURL, name }] (max 3 × 5 MB: images, PDF, TXT) } */
export const chatSend = asyncHandler(async (req, res) => {
  const message = str(req.body?.message, 1000);
  const filesIn = [].concat(req.body?.attachments || []).filter(Boolean);
  if (!message && !filesIn.length) return fail(res, 'Type a message or attach a file.');
  const attachments = await saveChatFiles(filesIn, 3);
  if (!req.session.user_id && req.body?.name) req.session.chat_name = str(req.body.name, 60);
  const id = chatIdentity(req);
  const last = await ChatMessage.findOne({ chat_key: id.key }).sort({ created_at: -1 }).lean();
  const msg = await ChatMessage.create({ chat_key: id.key, user_id: id.user_id, customer_name: id.name, sender: 'customer', message, attachments }).catch(async (e) => {
    await Promise.all(attachments.map((a) => removeUpload(a.url))); // don't leave orphan files
    throw e;
  });
  const out = [msg];
  // New conversation (or idle > 30 min): auto-acknowledge + notify admin
  if (!last || Date.now() - new Date(last.created_at).getTime() > 30 * 60 * 1000) {
    out.push(await ChatMessage.create({ chat_key: id.key, user_id: id.user_id, customer_name: id.name, sender: 'system', message: `Thanks for reaching out to HEXORA TECH! A specialist will join this chat shortly. ${SUPPORT_HOURS}`, read_by_admin: true }));
    await notifyAdmin('chat', 'New live chat message', (message || `📎 ${attachments.map((a) => a.name).join(', ')}`).slice(0, 120), { customer_name: id.name, link: `/admin/live-chat?key=${encodeURIComponent(id.key)}` });
  }
  res.status(201).json({ success: true, messages: out });
});

