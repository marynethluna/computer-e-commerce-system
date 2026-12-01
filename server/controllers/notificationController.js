/** Customer notifications (store header bell). Scoped to the signed-in customer only. */
import mongoose from 'mongoose';
import Notification from '../models/Notification.js';
import { asyncHandler } from '../helpers/asyncHandler.js';

const mine = (req) => ({ audience: 'customer', user_id: req.session.user_id });

/** GET /api/notifications?limit=20 */
export const list = asyncHandler(async (req, res) => {
  const limit = Math.min(50, Math.max(1, Number(req.query.limit) || 20));
  const [rows, unread] = await Promise.all([Notification.find(mine(req)).sort({ created_at: -1 }).limit(limit), Notification.countDocuments({ ...mine(req), is_read: false })]);
  res.json({ unread, notifications: rows });
});

/** POST /api/notifications/:id/read */
export const read = asyncHandler(async (req, res) => {
  if (!mongoose.isValidObjectId(req.params.id)) return res.status(404).json({ success: false, message: 'Notification not found' });
  await Notification.updateOne({ _id: req.params.id, ...mine(req) }, { is_read: true });
  res.json({ success: true });
});

/** POST /api/notifications/read-all */
export const readAll = asyncHandler(async (req, res) => {
  await Notification.updateMany({ ...mine(req), is_read: false }, { is_read: true });
  res.json({ success: true });
});
