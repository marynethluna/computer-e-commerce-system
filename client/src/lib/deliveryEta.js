/**
 * Delivery ETA – "Same-day delivery for orders before 2 PM".
 *
 * PURE and dependency-free. The SAME file lives in server/services/deliveryEta.js (authoritative: stored on the
 * order) and client/src/lib/deliveryEta.js (live preview on the product page and at checkout); a unit test checks
 * that both copies give identical answers. All wall-clock times are Manila time (UTC+8, no daylight saving).
 *
 *   zone        placed before 2:00 PM            placed after 2:00 PM
 *   same_day    today by 8:00 PM                 tomorrow by 8:00 PM
 *   next_day    tomorrow by 8:00 PM              the day after tomorrow by 8:00 PM
 *   provincial  2–5 business days (Mon–Fri)      counted from the next day
 *   pickup      ready 30–60 min after the store sees the order (orders 9:00 AM – 6:00 PM, so ≤ 60 min is promised);
 *               earlier orders by 10:00 AM, orders after 6:00 PM the next morning by 10:00 AM
 *
 * A preferred time slot narrows "by 8:00 PM" to the end of the slot; a slot that can no longer be reached today
 * (it ends less than 2 hours from now) moves a same-day delivery to the same slot tomorrow.
 * Online payments (GCash / Maya / bank transfer) count from the moment the payment is submitted, COD from placing.
 */
export const ETA_RULES = {
  cutoffHour: 14, // same-day cut-off: 2:00 PM
  deliverByHour: 20, // the last delivery run ends at 8:00 PM
  sameDayProvince: 'Cavite',
  sameDayCities: ['Trece Martires', 'General Trias', 'Tanza', 'Naic', 'Indang', 'Amadeo', 'Dasmariñas'],
  nextDayProvinces: ['Cavite', 'Metro Manila', 'Laguna'],
  provincialDays: [2, 5], // business days via partner courier
  minSlotLeadHours: 2, // a same-day slot needs this much time left to be reachable
  openHour: 9,
  pickupPrepMinutes: [30, 60], // ready 30–60 minutes after the store sees the order; the promise uses the upper bound
  pickupLastOrderHour: 18, // pick-up orders after 6:00 PM are ready the next morning
};

const HOUR = 3600e3;
const OFFSET = 8 * HOUR; // Asia/Manila
const R = ETA_RULES;

/** Manila calendar parts of an instant. */
function manila(t) {
  const d = new Date(t + OFFSET);
  return { y: d.getUTCFullYear(), m: d.getUTCMonth(), d: d.getUTCDate(), dow: d.getUTCDay(), hour: d.getUTCHours() + d.getUTCMinutes() / 60 + d.getUTCSeconds() / 3600 };
}
/** Manila wall-clock time `hour` on (day of `p` + addDays) → Date. */
const wall = (p, addDays, hour) => new Date(Date.UTC(p.y, p.m, p.d + addDays) + hour * HOUR - OFFSET);
const norm = (s) => String(s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').trim().toLowerCase();

/** 'same_day' | 'next_day' | 'provincial' for a delivery address. */
export function deliveryZone(province, city) {
  const pv = norm(province);
  if (pv === norm(R.sameDayProvince) && R.sameDayCities.some((c) => norm(c) === norm(city))) return 'same_day';
  if (R.nextDayProvinces.some((p) => norm(p) === pv)) return 'next_day';
  return 'provincial';
}

/** '3:00 PM – 6:00 PM' → [15, 18] · '12:00 NN – 3:00 PM' → [12, 15] · 'Anytime' / '' → null */
export function slotHours(slot) {
  const m = [...String(slot || '').matchAll(/(\d{1,2}):(\d{2})\s*(AM|PM|NN)/gi)];
  if (m.length < 2) return null;
  const h = ([, hh, mm, ap]) => {
    const a = ap.toUpperCase();
    return (a === 'NN' ? 12 : (Number(hh) % 12) + (a === 'PM' ? 12 : 0)) + Number(mm) / 60;
  };
  return [h(m[0]), h(m[1])];
}

/** Calendar days from day `p` until `n` business days (Mon–Fri) have passed. */
function businessDays(p, n) {
  let add = 0;
  for (let k = 0; k < n; ) {
    add += 1;
    const dow = (p.dow + add) % 7;
    if (dow !== 0 && dow !== 6) k += 1;
  }
  return add;
}

/** Milliseconds left before today's same-day cut-off, or 0 once it has passed. */
export function msUntilCutoff(now = Date.now()) {
  const t = +new Date(now);
  return Math.max(0, +wall(manila(t), 0, R.cutoffHour) - t);
}

/** Can this preferred slot still be delivered today? (always true for "Anytime") */
export function slotReachableToday(slot, now = Date.now()) {
  const sh = slotHours(slot);
  return !sh || sh[1] >= manila(+new Date(now)).hour + R.minSlotLeadHours;
}

/**
 * The delivery promise for an order placed (or paid) at `now`.
 * → { method, zone, same_day, cutoff_met, days, from, by, basis_at }
 *   days   calendar days after the basis day (0 = today)   by   latest promised time   from   earliest (provincial)
 */
export function deliveryEta({ now = Date.now(), method = 'delivery', province = '', city = '', slot = '' } = {}) {
  const t = +new Date(now);
  const p = manila(t);
  const basis_at = new Date(t);

  if (method === 'pickup') {
    const ready = (days, hour) => ({ method, zone: null, same_day: days === 0, cutoff_met: days === 0, days, from: null, by: wall(p, days, hour), basis_at });
    const prep = R.pickupPrepMinutes[1] / 60;
    if (p.hour < R.openHour) return ready(0, R.openHour + prep);
    if (p.hour < R.pickupLastOrderHour) {
      const by = Math.min(R.deliverByHour, Math.ceil((p.hour + prep) * 4) / 4); // next quarter hour
      return ready(0, by);
    }
    return ready(1, R.openHour + prep);
  }

  const zone = deliveryZone(province, city);
  const cutoff_met = p.hour < R.cutoffHour;
  if (zone === 'provincial') {
    const start = cutoff_met ? 0 : 1;
    const ps = manila(+wall(p, start, 12));
    const d1 = start + businessDays(ps, R.provincialDays[0]);
    const d2 = start + businessDays(ps, R.provincialDays[1]);
    return { method, zone, same_day: false, cutoff_met, days: d2, from: wall(p, d1, R.openHour), by: wall(p, d2, R.deliverByHour), basis_at };
  }

  let days = (zone === 'same_day' ? 0 : 1) + (cutoff_met ? 0 : 1);
  const sh = slotHours(slot);
  if (days === 0 && !slotReachableToday(slot, t)) days = 1;
  return { method, zone, same_day: days === 0, cutoff_met, days, from: null, by: wall(p, days, sh ? sh[1] : R.deliverByHour), basis_at };
}

/* ───────── wording (shared by the storefront, notifications and admin) ───────── */

const fmt = (d, o) => new Intl.DateTimeFormat('en-PH', { timeZone: 'Asia/Manila', ...o }).format(d);
const dayKey = (d) => fmt(d, { year: 'numeric', month: '2-digit', day: '2-digit' });
/** 8:00 PM · 12:00 NN */
export function clock(d) {
  const s = fmt(d, { hour: 'numeric', minute: '2-digit', hour12: true }).replace(/\u202f/g, ' ').toUpperCase();
  return s === '12:00 PM' ? '12:00 NN' : s;
}
/** "today" · "tomorrow" · "Fri, Dec 4" relative to `now` (Manila calendar). */
export function dayWord(d, now = Date.now()) {
  const n = manila(+new Date(now));
  if (dayKey(d) === dayKey(wall(n, 0, 12))) return 'today';
  if (dayKey(d) === dayKey(wall(n, 1, 12))) return 'tomorrow';
  return fmt(d, { weekday: 'short', month: 'short', day: 'numeric' });
}
/** "Today by 8:00 PM" · "Tomorrow, Dec 2 by 8:00 PM" · "Fri, Dec 4 – Wed, Dec 9" · pick-up: "Ready today by 4:15 PM" */
export function etaText(eta, now = Date.now()) {
  if (!eta?.by) return '';
  const by = new Date(eta.by);
  if (eta.from) return `${fmt(new Date(eta.from), { weekday: 'short', month: 'short', day: 'numeric' })} – ${fmt(by, { weekday: 'short', month: 'short', day: 'numeric' })}`;
  const w = dayWord(by, now);
  const day = w === 'tomorrow' ? `Tomorrow, ${fmt(by, { month: 'short', day: 'numeric' })}` : w === 'today' ? 'Today' : w;
  const ready = w === 'today' || w === 'tomorrow' ? day.charAt(0).toLowerCase() + day.slice(1) : day;
  return `${eta.method === 'pickup' ? `Ready ${ready}` : day} by ${clock(by)}`;
}
/** Short service name: "Same-day" · "Next-day" · "Standard" · "Pick-up" */
export function serviceName(eta) {
  if (!eta) return '';
  if (eta.method === 'pickup') return 'Pick-up';
  if (eta.same_day) return 'Same-day';
  if (eta.zone === 'provincial') return 'Standard';
  return eta.days === 1 ? 'Next-day' : 'Standard';
}
