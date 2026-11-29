/**
 * Customer dashboard API (Project A ProfileController + OrderController@cancel/tracking + addresses + coupons).
 * All routes are behind customerAuth.
 */
import bcrypt from 'bcryptjs';
import User from '../models/User.js';
import Order from '../models/Order.js';
import CustomerAddress from '../models/CustomerAddress.js';
import ClaimedCoupon from '../models/ClaimedCoupon.js';
import Ticket from '../models/Ticket.js';
import ReturnRequest from '../models/ReturnRequest.js';
import Feedback from '../models/Feedback.js';
import ChatMessage from '../models/ChatMessage.js';
import { asyncHandler } from '../helpers/asyncHandler.js';
import { saveDataUrl, removeUpload } from '../helpers/uploads.js';
import { notifyAdmin } from '../helpers/notify.js';
import { passwordProblem, isValidEmail, isMobile } from '../services/passwordRules.js';

const fail = (res, message, status = 422) => res.status(status).json({ success: false, message });
const NAME_RE = /^[\p{L}\s\-.']{1,50}$/u;
export const ORDER_STATUSES = ['active', 'preparing', 'ready', 'delivered', 'completed', 'cancelled'];
const OPEN = ['active', 'preparing', 'ready', 'delivered'];

const me = (req) => req.session.user_id;
const addrJSON = (a) => ({ id: a._id, label: a.label, address: a.address, city: a.city, province: a.province, zip: a.zip, is_default: a.is_default });

/** GET /api/account/overview – order counters, current order, support overview */
export const overview = asyncHandler(async (req, res) => {
  const uid = me(req);
  const [orders, tickets, returns, feedback, chats] = await Promise.all([
    Order.find({ user_id: uid }).sort({ created_at: -1 }).lean(),
    Ticket.find({ user_id: uid }).select('status').lean(),
    ReturnRequest.find({ user_id: uid }).select('status').lean(),
    Feedback.countDocuments({ user_id: uid }),
    ChatMessage.countDocuments({ chat_key: `u:${uid}` }),
  ]);
  const counts = Object.fromEntries(ORDER_STATUSES.map((s) => [s, 0]));
  orders.forEach((o) => { counts[o.status] = (counts[o.status] || 0) + 1; });
  const current = orders.find((o) => OPEN.includes(o.status)) || null;
  res.json({
    counts: { total: orders.length, ...counts },
    currentOrder: current && { ...current, id: current._id },
    support: {
      openTickets: tickets.filter((t) => ['open', 'in_progress'].includes(t.status)).length,
      totalTickets: tickets.length,
      pendingReturns: returns.filter((r) => r.status === 'pending').length,
      totalReturns: returns.length,
      feedback,
      chatMessages: chats,
    },
  });
});

/** GET /api/account/profile */
export const getProfile = asyncHandler(async (req, res) => {
  const user = await User.findById(me(req));
  if (!user) return fail(res, 'Account not found', 404);
  res.json(user);
});

/** PUT /api/account/profile { first_name, last_name, email, phone } */
export const updateProfile = asyncHandler(async (req, res) => {
  const t = (k) => String(req.body?.[k] ?? '').trim();
  const first_name = t('first_name'), last_name = t('last_name'), email = t('email').toLowerCase(), phone = t('phone');
  if (!NAME_RE.test(first_name) || !NAME_RE.test(last_name)) return fail(res, 'Names may contain letters, spaces, dots and hyphens only.');
  if (!isValidEmail(email)) return fail(res, 'Please enter a valid email address, e.g. name@example.com.');
  if (!isMobile(phone)) return fail(res, 'Mobile number must be exactly 11 digits (e.g. 09123456789).');
  if (await User.exists({ email, _id: { $ne: me(req) } })) return fail(res, 'That email is already used by another account.');
  if (await User.exists({ phone, _id: { $ne: me(req) } })) return fail(res, 'That mobile number is already used by another account.');
  const user = await User.findByIdAndUpdate(me(req), { first_name, last_name, email, phone }, { new: true });
  Object.assign(req.session, { first_name, last_name, email });
  res.json({ success: true, message: 'Profile updated.', user });
});

/** POST /api/account/password { current_password, new_password, confirm_password } */
export const changePassword = asyncHandler(async (req, res) => {
  const { current_password = '', new_password = '', confirm_password = '' } = req.body || {};
  const user = await User.findById(me(req)).select('+password');
  if (!user || !(await bcrypt.compare(String(current_password), user.password))) return fail(res, 'Your current password is incorrect.');
  if (new_password !== confirm_password) return fail(res, 'New passwords do not match.');
  const problem = passwordProblem(new_password);
  if (problem) return fail(res, problem);
  if (await bcrypt.compare(String(new_password), user.password)) return fail(res, 'Choose a password different from your current one.');
  user.password = await bcrypt.hash(String(new_password), 12);
  await user.save();
  res.json({ success: true, message: 'Password changed successfully.' });
});

/** POST /api/account/avatar { image: dataURL }  ·  DELETE /api/account/avatar */
export const uploadAvatar = asyncHandler(async (req, res) => {
  const url = await saveDataUrl(req.body?.image, 'avatars');
  if (!url) return fail(res, 'Please choose an image.');
  const user = await User.findById(me(req));
  await removeUpload(user.profile_picture);
  user.profile_picture = url;
  await user.save();
  req.session.profile_picture = url;
  res.json({ success: true, message: 'Profile picture updated.', profile_picture: url });
});
export const removeAvatar = asyncHandler(async (req, res) => {
  const user = await User.findById(me(req));
  await removeUpload(user.profile_picture);
  user.profile_picture = '';
  await user.save();
  req.session.profile_picture = '';
  res.json({ success: true, message: 'Profile picture removed.', profile_picture: '' });
});

/* ───────────── Addresses ───────────── */
function readAddress(body) {
  const t = (k) => String(body?.[k] ?? '').trim();
  const a = { label: t('label') || 'Home', address: t('address'), city: t('city'), province: t('province'), zip: t('zip') };
  if (!a.address || a.address.length < 5) return [null, 'Please enter the house/unit number, street and barangay.'];
  if (!a.province || !a.city) return [null, 'Please select a province and city.'];
  if (!/^\d{4}$/.test(a.zip)) return [null, 'ZIP code must be 4 digits.'];
  if (a.label.length > 30) return [null, 'Label is too long.'];
  return [a, null];
}

export const listAddresses = asyncHandler(async (req, res) => {
  const rows = await CustomerAddress.find({ user_id: me(req) }).sort({ is_default: -1, created_at: 1 }).lean();
  res.json(rows.map(addrJSON));
});

export const createAddress = asyncHandler(async (req, res) => {
  const [a, err] = readAddress(req.body);
  if (err) return fail(res, err);
  const count = await CustomerAddress.countDocuments({ user_id: me(req) });
  if (count >= 10) return fail(res, 'You can save up to 10 addresses.');
  const makeDefault = Boolean(req.body?.is_default) || count === 0;
  if (makeDefault) await CustomerAddress.updateMany({ user_id: me(req) }, { is_default: false });
  const row = await CustomerAddress.create({ ...a, user_id: me(req), is_default: makeDefault });
  res.status(201).json({ success: true, message: 'Address saved.', address: addrJSON(row) });
});

export const updateAddress = asyncHandler(async (req, res) => {
  const [a, err] = readAddress(req.body);
  if (err) return fail(res, err);
  const row = await CustomerAddress.findOne({ _id: req.params.id, user_id: me(req) });
  if (!row) return fail(res, 'Address not found', 404);
  Object.assign(row, a);
  if (req.body?.is_default) {
    await CustomerAddress.updateMany({ user_id: me(req) }, { is_default: false });
    row.is_default = true;
  }
  await row.save();
  res.json({ success: true, message: 'Address updated.', address: addrJSON(row) });
});

export const setDefaultAddress = asyncHandler(async (req, res) => {
  const row = await CustomerAddress.findOne({ _id: req.params.id, user_id: me(req) });
  if (!row) return fail(res, 'Address not found', 404);
  await CustomerAddress.updateMany({ user_id: me(req) }, { is_default: false });
  row.is_default = true;
  await row.save();
  res.json({ success: true, message: 'Default delivery address updated.' });
});

export const deleteAddress = asyncHandler(async (req, res) => {
  const row = await CustomerAddress.findOneAndDelete({ _id: req.params.id, user_id: me(req) });
  if (!row) return fail(res, 'Address not found', 404);
  if (row.is_default) {
    const next = await CustomerAddress.findOne({ user_id: me(req) }).sort({ created_at: 1 });
    if (next) { next.is_default = true; await next.save(); }
  }
  res.json({ success: true, message: 'Address deleted.' });
});

/* ───────────── Coupons ───────────── */
/** GET /api/account/coupons – claimed coupons with status available | used | expired */
export const myCoupons = asyncHandler(async (req, res) => {
  const rows = await ClaimedCoupon.find({ user_id: me(req) }).populate('promotion_id').sort({ claimed_at: -1 }).lean();
  const now = new Date();
  res.json(
    rows
      .filter((c) => c.promotion_id)
      .map((c) => {
        const p = c.promotion_id;
        const expiry = [c.expires_at, p.expires_at].filter(Boolean).map((d) => new Date(d)).sort((a, b) => a - b)[0] || null;
        const status = c.used_at ? 'used' : (expiry && expiry < now) || !p.is_active ? 'expired' : 'available';
        return {
          id: c._id,
          code: p.code,
          description: p.description,
          discount_type: p.discount_type,
          discount_value: p.discount_value,
          min_order: p.min_order,
          is_free_delivery: p.is_free_delivery,
          claimed_at: c.claimed_at,
          used_at: c.used_at,
          expires_at: expiry,
          status,
        };
      })
  );
});

/* ───────────── Orders ───────────── */
/** POST /api/orders/:orderNumber/cancel { reason } – Project A: only while status is still "active" */
export const cancelOrder = asyncHandler(async (req, res) => {
  const order = await Order.findOne({ order_number: req.params.orderNumber, user_id: me(req) });
  if (!order) return fail(res, 'Order not found', 404);
  if (order.status !== 'active') return fail(res, 'This order can no longer be cancelled because it is already being prepared.');
  const reason = String(req.body?.reason ?? '').trim().slice(0, 255);
  order.status = 'cancelled';
  order.cancelled_at = new Date();
  order.cancellation_reason = reason || 'Cancelled by customer';
  order.status_history.push({ status: 'cancelled', at: new Date() });
  await order.save();
  // Return reserved stock (checkout decremented it)
  const Product = (await import('../models/Product.js')).default;
  await Promise.all(order.items.map((it) => Product.updateOne({ _id: it.product_id }, { $inc: { stock: it.quantity } })));
  await notifyAdmin('order', `Order ${order.order_number} cancelled`, reason || 'Cancelled by customer', { customer_name: order.customer_name, link: `/admin/orders?search=${order.order_number}` });
  res.json({ success: true, message: 'Your order has been cancelled.', order });
});
