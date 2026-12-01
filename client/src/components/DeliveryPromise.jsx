import { useEffect, useState } from 'react';
import { AccountAPI } from '../lib/api';
import { useSession } from '../context/SessionContext';
import { deliveryEta, deliveryZone, etaText, msUntilCutoff, ETA_RULES } from '../lib/deliveryEta';
import { POLICIES } from '../config/policies';
import { TruckIcon, ClockIcon, PinIcon } from './Icons';

/** Current time, re-rendered every `every` ms. `offset` = store clock − device clock (from the server). */
export function useNow(every = 30_000, offset = 0) {
  const [now, setNow] = useState(() => Date.now() + offset);
  useEffect(() => {
    setNow(Date.now() + offset);
    const t = setInterval(() => setNow(Date.now() + offset), every);
    return () => clearInterval(t);
  }, [every, offset]);
  return now;
}

/** 2 h 14 min · 45 min */
export function countdown(ms) {
  const m = Math.max(1, Math.ceil(ms / 60_000));
  const h = Math.floor(m / 60);
  return h ? `${h} h ${String(m % 60).padStart(2, '0')} min` : `${m} min`;
}

/** Logged-in shopper's default delivery address (for a personal ETA), otherwise null. */
function useDefaultAddress() {
  const { isLoggedIn } = useSession();
  const [addr, setAddr] = useState(null);
  useEffect(() => {
    if (!isLoggedIn) return setAddr(null);
    let live = true;
    AccountAPI.addresses()
      .then((rows) => live && setAddr(rows.find((a) => a.is_default) || rows[0] || null))
      .catch(() => {});
    return () => { live = false; };
  }, [isLoggedIn]);
  return addr?.province && addr?.city ? addr : null;
}

const AREA = ETA_RULES.sameDayCities;
const areaShort = `${AREA.slice(0, 3).join(', ')} +${AREA.length - 3} more Cavite areas`;

/**
 * Product page delivery promise – "Same-day delivery for orders before 2 PM" as a live ETA:
 * countdown to the cut-off, the delivery day it buys, personalised to the shopper's default address.
 */
export default function DeliveryPromise() {
  const now = useNow();
  const addr = useDefaultAddress();
  const left = msUntilCutoff(now);
  const zone = addr ? deliveryZone(addr.province, addr.city) : 'same_day';
  const eta = deliveryEta({ now, province: addr?.province || 'Cavite', city: addr?.city || AREA[0] });
  const when = etaText(eta, now);
  const to = addr ? `to ${addr.city}, ${addr.province}` : '';

  let head;
  let sub;
  if (zone === 'same_day') {
    head = left ? <>Order within <span className="text-primary-ink">{countdown(left)}</span> – get it <b>today by 8:00 PM</b></> : <>Order now – get it <b>{when.replace(/^Tomorrow/, 'tomorrow')}</b></>;
    sub = left
      ? `Same-day delivery ${to || `in ${areaShort}`}.`
      : `Today's ${POLICIES.delivery.sameDayCutoff} same-day cut-off has passed${to ? ` · delivering ${to}` : ''}.`;
  } else if (zone === 'next_day') {
    head = <>Get it <b>{when.replace(/^Tomorrow/, 'tomorrow')}</b>{left ? <> – order within <span className="text-primary-ink">{countdown(left)}</span></> : null}</>;
    sub = `Next-day delivery ${to}. Same-day is available in ${areaShort}.`;
  } else {
    head = <>Arrives <b>{when}</b></>;
    sub = `Partner courier ${to} (${ETA_RULES.provincialDays.join('–')} business days).`;
  }

  return (
    <div className="mt-4 rounded-xl border border-line bg-subtle px-4 py-3 text-sm" aria-live="off">
      <p className="flex items-start gap-2.5 text-fg">
        <TruckIcon className="mt-0.5 h-4.5 w-4.5 shrink-0 text-primary" />
        <span>{head}</span>
      </p>
      <p className="mt-1 pl-7 text-xs text-muted">{sub}</p>
      <details className="group mt-1.5 pl-7 text-xs">
        <summary className="cursor-pointer list-none font-medium text-primary-ink hover:text-primary-hover [&::-webkit-details-marker]:hidden">
          How delivery times work <span className="inline-block transition-transform group-open:rotate-180">▾</span>
        </summary>
        <ul className="mt-2 space-y-1.5 text-muted">
          <li className="flex gap-2"><ClockIcon className="mt-px h-3.5 w-3.5 shrink-0" /> <span><b className="text-fg">Same-day</b> for orders placed before {POLICIES.delivery.sameDayCutoff} (GCash, Maya and bank transfer: paid before {POLICIES.delivery.sameDayCutoff}). Delivered by 8:00 PM.</span></li>
          <li className="flex gap-2"><PinIcon className="mt-px h-3.5 w-3.5 shrink-0" /> <span>Same-day area: {AREA.join(', ')} (Cavite).</span></li>
          <li className="flex gap-2"><TruckIcon className="mt-px h-3.5 w-3.5 shrink-0" /> <span><b className="text-fg">Next-day</b> to {POLICIES.delivery.nextDayArea}; other covered provinces {ETA_RULES.provincialDays.join('–')} business days. After the cut-off, add one day.</span></li>
        </ul>
      </details>
    </div>
  );
}
