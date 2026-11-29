import mongoose from 'mongoose';
import { withId, stamps } from './_json.js';

/** Port of Project A Ticket + TicketReply (replies embedded). */
const replySchema = new mongoose.Schema(
  { sender_type: { type: String, enum: ['customer', 'admin'], required: true }, message: { type: String, required: true, maxlength: 2000 }, created_at: { type: Date, default: Date.now } },
  { _id: true }
);
export const TICKET_CATEGORIES = ['Order Issue', 'Delivery Concern', 'Payment Concern', 'Product Inquiry', 'Warranty Claim', 'Technical Support', 'Account Concern', 'Other'];
export const TICKET_STATUSES = ['open', 'in_progress', 'resolved', 'closed'];
const ticketSchema = new mongoose.Schema(
  {
    ticket_number: { type: String, required: true, unique: true },
    user_id: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    customer_name: String,
    customer_email: String,
    subject: { type: String, required: true, maxlength: 150 },
    category: { type: String, enum: TICKET_CATEGORIES, default: 'Other' },
    priority: { type: String, enum: ['low', 'medium', 'high'], default: 'medium' },
    order_number: { type: String, default: '' },
    issue_description: { type: String, required: true, maxlength: 3000 },
    attachment_path: { type: String, default: '' },
    status: { type: String, enum: TICKET_STATUSES, default: 'open', index: true },
    replies: [replySchema],
  },
  { collection: 'tickets', versionKey: false, timestamps: stamps, toJSON: withId }
);
export default mongoose.models.Ticket || mongoose.model('Ticket', ticketSchema);
