/**
 * Background order jobs (no extra dependencies – a simple interval in the API process):
 *   • unpaid online orders past their payment deadline → cancelled by the system, stock released
 *   • delivered orders not confirmed within AUTO_COMPLETE_DAYS → completed
 * The same checks also run on demand (customer order list, admin order list), so results are correct
 * even right after a restart.
 */
import Order from '../models/Order.js';
import { expireOrder, autoComplete } from './orderService.js';
import { settings } from '../config/settings.js';

export async function expireUnpaid(filter = {}) {
  const due = await Order.find({ ...filter, status: 'pending', payment_status: { $in: ['unpaid', 'failed'] }, payment_deadline: { $lt: new Date() } }, { _id: 1 }).limit(100).lean();
  let n = 0;
  for (const o of due) if (await expireOrder(o._id)) n += 1;
  return n;
}

export async function completeDelivered(filter = {}) {
  const before = new Date(Date.now() - settings.autoCompleteDays * 864e5);
  const due = await Order.find({ ...filter, status: 'delivered', delivered_at: { $lt: before } }, { _id: 1 }).limit(100).lean();
  let n = 0;
  for (const o of due) if (await autoComplete(o._id)) n += 1;
  return n;
}

export async function runOrderJobs(filter = {}) {
  try {
    await expireUnpaid(filter);
    await completeDelivered(filter);
  } catch (e) {
    console.warn('Order jobs failed:', e.message);
  }
}

export function startOrderJobs(everyMs = 60_000) {
  runOrderJobs();
  const t = setInterval(runOrderJobs, everyMs);
  t.unref?.();
  return t;
}
