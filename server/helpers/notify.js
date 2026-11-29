import Notification from '../models/Notification.js';

/** Admin notification (Project A Notification::create) – never blocks the customer action. */
export async function notifyAdmin(type, title, message = '', { customer_name = '', link = '' } = {}) {
  try {
    await Notification.create({ type, title, message, customer_name, related_link: link });
  } catch (e) {
    console.warn('notifyAdmin failed:', e.message);
  }
}

/** Human-friendly reference numbers: TCK-20261128-4821 */
export const refNumber = (prefix) => {
  const d = new Date();
  const ymd = `${d.getFullYear()}${String(d.getMonth() + 1).padStart(2, '0')}${String(d.getDate()).padStart(2, '0')}`;
  return `${prefix}-${ymd}-${Math.floor(1000 + Math.random() * 9000)}`;
};
