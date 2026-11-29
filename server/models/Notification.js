import mongoose from 'mongoose';
import { withId, stamps } from './_json.js';

/** Port of Project A Notification (admin bell: new orders, tickets, returns, reviews, feedback, chats). */
const notificationSchema = new mongoose.Schema(
  {
    type: { type: String, enum: ['order', 'ticket', 'return', 'review', 'feedback', 'chat', 'stock', 'customer'], required: true },
    title: { type: String, required: true },
    message: { type: String, default: '' },
    customer_name: { type: String, default: '' },
    related_link: { type: String, default: '' },
    is_read: { type: Boolean, default: false, index: true },
  },
  { collection: 'notifications', versionKey: false, timestamps: stamps, toJSON: withId }
);
export default mongoose.models.Notification || mongoose.model('Notification', notificationSchema);
