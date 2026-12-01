import mongoose from 'mongoose';

/**
 * Outbox for customer emails / SMS (collection outbound_messages). Every message is stored here first, then
 * handed to the transport configured in services/messaging.js:
 *   status  logged → no provider configured (MESSAGE_WEBHOOK_URL unset): kept for the admin to see / resend
 *           sent   → accepted by the webhook (2xx)
 *           failed → webhook error (error holds the reason)
 */
const outboundMessageSchema = new mongoose.Schema(
  {
    channel: { type: String, enum: ['email', 'sms'], required: true },
    to: { type: String, required: true },
    subject: { type: String, default: '' },
    body: { type: String, required: true },
    link: { type: String, default: '' },
    kind: { type: String, default: 'general', index: true }, // back_in_stock | discontinued | …
    status: { type: String, enum: ['logged', 'sent', 'failed'], default: 'logged', index: true },
    error: { type: String, default: '' },
    sent_at: { type: Date, default: null },
  },
  { collection: 'outbound_messages', versionKey: false, timestamps: { createdAt: 'created_at', updatedAt: 'updated_at' } }
);

export default mongoose.models.OutboundMessage || mongoose.model('OutboundMessage', outboundMessageSchema);
