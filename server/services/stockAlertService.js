/**
 * "Notify me when available" – subscribe, then send exactly once when the item is back.
 *
 * Triggers (no stock code path has to remember to call us):
 *   • right after an admin stock change (product form, Stock modal)            → processStockAlerts({ productIds })
 *   • every minute with the order jobs (cancellations, expiries, return restocks) → processStockAlerts()
 * Each alert is claimed with an atomic waiting → notified update before its message is sent, so two runs can
 * never message the same shopper twice.
 */
import Product from '../models/Product.js';
import StockAlert from '../models/StockAlert.js';
import { sendMessage } from './messaging.js';
import { isSellable, unitsResolver, redirectFor, productUrl } from './catalogRules.js';

export class AlertError extends Error {
  constructor(message, status = 422) {
    super(message);
    this.status = status;
  }
}

const EMAIL_RX = /^[^\s@]{1,64}@[^\s@]{1,190}\.[a-z]{2,}$/i;
/** PH mobile → 09XXXXXXXXX (accepts +63 / 63 / spaces / dashes) (PURE). */
export function normalizeMobile(v) {
  let d = String(v || '').replace(/[\s\-().]/g, '');
  if (d.startsWith('+63')) d = `0${d.slice(3)}`;
  else if (/^63\d{10}$/.test(d)) d = `0${d.slice(2)}`;
  return /^09\d{9}$/.test(d) ? d : null;
}
/** Validate channel + contact (PURE) → [contact, error]. */
export function readContact(channel, raw) {
  if (channel === 'email') {
    const e = String(raw || '').trim().toLowerCase();
    return EMAIL_RX.test(e) && e.length <= 120 ? [e, null] : [null, 'Please enter a valid email address.'];
  }
  if (channel === 'sms') {
    const m = normalizeMobile(raw);
    return m ? [m, null] : [null, 'Please enter a mobile number like 09171234567.'];
  }
  return [null, 'Choose email or SMS.'];
}
/** a***@gmail.com · 0917***4567 – for confirmations shown back to the shopper (PURE). */
export const maskContact = (c) => (c.includes('@') ? c.replace(/^(.)[^@]*(@.*)$/, '$1***$2') : c.replace(/^(\d{4})\d+(\d{4})$/, '$1***$2'));

/**
 * POST /api/products/:id/notify { channel, contact }
 * Guests may subscribe; a logged-in shopper's alert is linked to the account (bell notification too).
 */
export async function subscribe(productKey, { channel, contact } = {}, userId = null) {
  const product = /^\d+$/.test(String(productKey)) ? await Product.findById(Number(productKey)) : await Product.findOne({ slug: String(productKey) });
  if (!product || !isSellable(product)) throw new AlertError('This product is no longer available.', 404);
  const [to, err] = readContact(channel, contact);
  if (err) throw new AlertError(err);

  const unitsOf = await unitsResolver([product]);
  if (unitsOf(product) > 0) throw new AlertError(`${product.name} is in stock – you can order it now.`, 409);

  if ((await StockAlert.countDocuments({ contact: to, status: 'waiting' })) >= 30) throw new AlertError('You already have 30 restock alerts waiting. You will hear from us as items come back.', 429);
  const key = { product_id: product._id, channel, contact: to, status: 'waiting' };
  const existing = await StockAlert.findOne(key).lean();
  if (existing) return { alert: existing, already: true, masked: maskContact(to) };
  try {
    const alert = await StockAlert.create({ ...key, product_name: product.name, user_id: userId || null });
    return { alert: alert.toObject(), already: false, masked: maskContact(to) };
  } catch (e) {
    if (e?.code === 11000) return { alert: await StockAlert.findOne(key).lean(), already: true, masked: maskContact(to) }; // double click race
    throw e;
  }
}

function backInStockText(product) {
  const what = product.name;
  return {
    subject: `Back in stock: ${what}`,
    body: `Good news! ${what} is back in stock at HEXORA TECH. Stock is limited – order now: ${productUrl(product)}`,
    sms: `HEXORA TECH: ${what} is back in stock. Order now before it sells out: ${productUrl(product)}`,
  };
}

/** Claim one waiting alert (atomic) and send its message. Returns true when this call sent it. */
async function deliver(alert, patch, message) {
  const claimed = await StockAlert.findOneAndUpdate({ _id: alert._id, status: 'waiting' }, { $set: patch }, { new: true });
  if (!claimed) return false; // another run got it first
  const msg = await sendMessage({ channel: alert.channel, to: alert.contact, ...message, userId: alert.user_id });
  await StockAlert.updateOne({ _id: alert._id }, { $set: { message_id: msg._id } });
  return true;
}

/**
 * Check waiting alerts (optionally only for some products) and notify the ones whose item is buyable again.
 * Alerts of discontinued / removed products are closed – with a pointer to the replacement when there is one.
 */
export async function processStockAlerts({ productIds = null } = {}) {
  const q = { status: 'waiting', ...(productIds ? { product_id: { $in: productIds.map(Number) } } : {}) };
  const ids = await StockAlert.distinct('product_id', q);
  if (!ids.length) return { notified: 0, closed: 0 };
  const products = await Product.find({ _id: { $in: ids } });
  const byId = new Map(products.map((p) => [p._id, p]));
  const unitsOf = await unitsResolver(products);
  let notified = 0;
  let closed = 0;

  for (const id of ids) {
    const product = byId.get(id);
    const alerts = await StockAlert.find({ ...q, product_id: id }).limit(500).lean();
    if (!product || !isSellable(product)) {
      const discontinued = product?.discontinued_at;
      const target = discontinued ? await redirectFor(product) : null;
      for (const a of alerts) {
        const name = product?.name || a.product_name;
        const msg = target?.type === 'product'
          ? { subject: `${name} has been discontinued`, body: `${name} has been discontinued, so it won't be restocked. Its closest replacement is ${target.name}: ${target.url}`, link: target.url }
          : { subject: `${name} won't be restocked`, body: `${name} is no longer sold at HEXORA TECH, so it won't be restocked.${target ? ` See similar products: ${target.url}` : ''}`, link: target?.url || '/products' };
        const bell = { title: msg.subject, message: msg.body };
        if (await deliver(a, { status: 'closed', closed_reason: discontinued ? 'discontinued' : 'unavailable' }, { ...msg, kind: 'discontinued', bell })) closed += 1;
      }
      continue;
    }
    for (const a of alerts) {
      if (unitsOf(product) <= 0) continue;
      const t = backInStockText(product);
      const sent = await deliver(a, { status: 'notified', notified_at: new Date() }, {
        subject: t.subject,
        body: a.channel === 'sms' ? t.sms : t.body,
        link: productUrl(product),
        kind: 'back_in_stock',
        bell: { title: t.subject, message: 'It is available again – order before it sells out.' },
      });
      if (sent) notified += 1;
    }
  }
  return { notified, closed };
}

/** Admin view: waiting alert counts per product for the given products. */
export async function waitingCounts(productIds) {
  const rows = await StockAlert.aggregate([
    { $match: { status: 'waiting', ...(productIds ? { product_id: { $in: productIds } } : {}) } },
    { $group: { _id: '$product_id', n: { $sum: 1 } } },
  ]);
  return new Map(rows.map((r) => [r._id, r.n]));
}
