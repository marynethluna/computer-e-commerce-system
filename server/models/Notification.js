import mongoose from 'mongoose';
import { withId, stamps } from './_json.js';

/** Port of Project A Notification (admin bell: new orders, tickets, returns, reviews, feedback, chats) + customer order notifications. */
const notificationSchema = new mongoose.Schema(
  {
    // admin bell (default) or a customer's own notifications (order / payment / shipping / return / refund updates)
    audience: { type: String, enum: ['admin', 'customer'], default: 'admin', index: true },
    user_id: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null, index: true },
    type: { type: String, enum: ['order', 'payment', 'shipping', 'refund', 'ticket', 'return', 'review', 'feedback', 'chat', 'stock', 'customer'], required: true },
    title: { type: String, required: true },
    message: { type: String, default: '' },
    customer_name: { type: String, default: '' },
    related_link: { type: String, default: '' },
    is_read: { type: Boolean, default: false, index: true },
  },
  { collection: 'notifications', versionKey: false, timestamps: stamps, toJSON: withId }
);
export default mongoose.models.Notification || mongoose.model('Notification', notificationSchema);
