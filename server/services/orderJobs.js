/**
 * Background order jobs (no extra dependencies – a simple interval in the API process):
 *   • unpaid online orders past their payment deadline → cancelled by the system, stock released
 *   • delivered orders not confirmed within AUTO_COMPLETE_DAYS → completed
 * The same checks also run on demand (customer order list, admin order list), so results are correct
 * even right after a restart.
 */
import Order from '../models/Order.js';
import { expireOrder, autoComplete, completePaidPickup } from './orderService.js';
import { settings } from '../config/settings.js';
import { processStockAlerts } from './stockAlertService.js';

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

/** Pick-up orders already handed over and paid (e.g. marked before this rule existed) → completed by the store. */
export async function completePickups(filter = {}) {
  const due = await Order.find({ ...filter, status: 'delivered', delivery_method: 'pickup', payment_status: { $in: ['paid', 'partially_refunded'] } }, { _id: 1 }).limit(100).lean();
  let n = 0;
  for (const o of due) if (await completePaidPickup(o._id)) n += 1;
  return n;
}

export async function runOrderJobs(filter = {}) {
  try {
    await expireUnpaid(filter);
    await completePickups(filter);
    await completeDelivered(filter);
  } catch (e) {
    console.warn('Order jobs failed:', e.message);
  }
}

/** Background tick: order jobs, then restock alerts (stock also returns via cancellations, expiries and return restocks). */
async function tick() {
  await runOrderJobs();
  await processStockAlerts().catch((e) => console.warn('Stock alerts failed:', e.message));
}

export function startOrderJobs(everyMs = 60_000) {
  tick();
  const t = setInterval(tick, everyMs);
  t.unref?.();
  return t;
}
