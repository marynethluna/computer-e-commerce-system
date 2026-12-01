/**
 * Customer email / SMS delivery – dependency-free.
 *
 *  • Every message is written to the outbound_messages collection (audit trail + admin view).
 *  • MESSAGE_WEBHOOK_URL set   → the message is POSTed there as JSON
 *                                { channel, to, subject, body, link, kind, id } – plug in any email/SMS gateway,
 *                                Zapier / Make / n8n flow or your own mailer. 2xx = sent, anything else = failed.
 *  • MESSAGE_WEBHOOK_URL unset → status "logged" (nothing leaves the server; shown in Admin → Products → Stock).
 *
 * Logged-in shoppers also get the same text in their in-store notification bell.
 */
import OutboundMessage from '../models/OutboundMessage.js';
import { notifyCustomer } from '../helpers/notify.js';

export const PUBLIC_URL = () => String(process.env.PUBLIC_URL || '').replace(/\/+$/, '');

export async function sendMessage({ channel, to, subject = '', body, link = '', kind = 'general', userId = null, bell = null }) {
  const msg = await OutboundMessage.create({ channel, to, subject, body, link, kind });
  const url = process.env.MESSAGE_WEBHOOK_URL;
  if (url) {
    try {
      const r = await fetch(url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', ...(process.env.MESSAGE_WEBHOOK_TOKEN ? { Authorization: `Bearer ${process.env.MESSAGE_WEBHOOK_TOKEN}` } : {}) },
        body: JSON.stringify({ id: String(msg._id), channel, to, subject, body, link: link && PUBLIC_URL() ? `${PUBLIC_URL()}${link}` : link, kind }),
        signal: AbortSignal.timeout(8000),
      });
      Object.assign(msg, r.ok ? { status: 'sent', sent_at: new Date() } : { status: 'failed', error: `HTTP ${r.status}` });
    } catch (e) {
      Object.assign(msg, { status: 'failed', error: String(e.message || e).slice(0, 200) });
    }
    await msg.save();
  } else if (process.env.NODE_ENV !== 'test') {
    console.info(`✉️  [${channel} → ${to}] ${subject || body.slice(0, 60)} (logged – set MESSAGE_WEBHOOK_URL to deliver)`);
  }
  if (userId && bell) await notifyCustomer(userId, 'stock', bell.title, bell.message, link);
  return msg;
}
