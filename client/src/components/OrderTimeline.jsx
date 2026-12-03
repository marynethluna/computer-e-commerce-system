import { STATUS_META, stepLabel, TRACK_STEPS, PAYMENT_META, paymentLabel, RETURN_META, fmtDate } from '../lib/orderStatus';
import { CheckIcon, CloseIcon, TruckIcon, PinIcon } from './Icons';
import { orderEta } from '../lib/orderEta';

const when = (d) => (d ? new Date(d).toLocaleString('en-PH', { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' }) : '');
const lastAt = (order, status) => [...(order.status_history || [])].reverse().find((h) => h.status === status)?.at;

/** Main fulfilment steps. Courier legs (in transit / out for delivery) are shown under "Shipped" and in TrackingTimeline. */
function steps(order) {
  const pickup = order.delivery_method === 'pickup';
  return pickup
    ? [['pending', 'Order placed'], ['preparing', 'Preparing'], ['ready_to_ship', 'Ready for pick-up'], ['delivered', 'Picked up'], ['completed', 'Completed']]
    : [['pending', 'Order placed'], ['preparing', 'Preparing'], ['ready_to_ship', 'Ready to ship'], ['shipped', 'Shipped'], ['delivered', 'Delivered'], ['completed', 'Completed']];
}
const STEP_OF = { in_transit: 'shipped', out_for_delivery: 'shipped' };

/** Step-by-step order progress (marketplace style), accent colour for completed steps. */
export default function OrderTimeline({ order, compact = false }) {
  if (order.status === 'cancelled') {
    return (
      <div className="flex items-start gap-3 rounded-xl border border-danger-line bg-danger-soft p-4 text-sm">
        <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-danger text-on-primary"><CloseIcon className="h-4 w-4" /></span>
        <div>
          <p className="font-semibold text-danger">Order cancelled{order.cancelled_by ? ` by ${order.cancelled_by === 'seller' ? 'the seller' : order.cancelled_by === 'system' ? 'the system' : 'you'}` : ''}</p>
          <p className="text-muted">{order.cancellation_reason || 'This order was cancelled.'} {order.cancelled_at && `· ${when(order.cancelled_at)}`}</p>
        </div>
      </div>
    );
  }
  const list = steps(order);
  const current = list.findIndex(([s]) => s === (STEP_OF[order.status] || order.status));
  const cols = list.length === 5 ? 'sm:grid-cols-5' : 'sm:grid-cols-6';
  const compactCols = list.length === 5 ? 'grid-cols-5' : 'grid-cols-6';
  return (
    <ol className={`grid gap-0 ${compact ? compactCols : `grid-cols-1 ${cols}`}`} aria-label="Order progress">
      {list.map(([s, text], i) => {
        const done = i <= current;
        const active = i === current;
        const at = s === 'pending' ? order.created_at : lastAt(order, s) || (s === 'shipped' && order.shipment?.shipped_at);
        const sub = active && STEP_OF[order.status] ? STATUS_META[order.status].label : '';
        return (
          <li key={s} className={`relative flex gap-3 pb-6 last:pb-0 ${compact ? 'flex-col items-center pb-0 text-center' : 'sm:flex-col sm:items-center sm:pb-0 sm:text-center'}`} aria-current={active ? 'step' : undefined}>
            {i < list.length - 1 && (
              <span aria-hidden="true" className={`absolute ${compact ? 'left-1/2 top-4 h-0.5 w-full' : 'left-4 top-8 h-[calc(100%-2rem)] w-0.5 sm:left-1/2 sm:top-4 sm:h-0.5 sm:w-full'} ${i < current ? 'bg-accent' : 'bg-line'}`} />
            )}
            <span className={`relative z-10 flex h-8 w-8 shrink-0 items-center justify-center rounded-full border-2 text-xs font-semibold ${done ? 'border-accent bg-accent text-on-accent' : 'border-line bg-surface text-faint'} ${active ? 'ring-4 ring-accent-soft' : ''}`}>
              {done ? <CheckIcon className="h-4 w-4" /> : i + 1}
            </span>
            <div className={compact ? 'mt-2' : 'sm:mt-2.5'}>
              <p className={`text-xs font-semibold sm:text-[13px] ${done ? 'text-fg' : 'text-faint'}`}>{text}</p>
              {!compact && <p className="text-[11px] text-muted">{sub ? <span className="font-medium text-accent-ink">{sub}</span> : at && done ? when(at) : active ? STATUS_META[s]?.desc : ''}</p>}
            </div>
          </li>
        );
      })}
    </ol>
  );
}

/**
 * Courier tracking: Shipped → In transit → Out for delivery → Delivered + event log.
 * `compact` – used under the main OrderTimeline (order detail pages): shows only what the main stepper does not
 * (courier, tracking no., shipped / estimated date and the courier events) – no second stepper or status.
 */
export function TrackingTimeline({ order, compact = false }) {
  const sh = order.shipment || {};
  const current = TRACK_STEPS.indexOf(['completed'].includes(order.status) ? 'delivered' : order.status);
  const events = [...(order.tracking_events || [])].reverse();
  if (compact) {
    const eta = order.delivered_at ? null : sh.estimated_delivery ? fmtDate(sh.estimated_delivery, false) : orderEta(order)?.text;
    return (
      <div className="space-y-4">
        <dl className="grid grid-cols-2 gap-3 rounded-xl border border-line bg-subtle p-4 text-sm sm:grid-cols-3">
          <div><dt className="text-xs text-muted">Courier</dt><dd className="font-medium">{sh.courier || '—'}</dd></div>
          <div><dt className="text-xs text-muted">Tracking no.</dt><dd className="font-mono font-medium">{sh.tracking_number || '—'}</dd></div>
          {eta ? <div><dt className="text-xs text-muted">Estimated delivery</dt><dd className="font-medium">{eta}</dd></div> : sh.shipped_at ? <div><dt className="text-xs text-muted">Shipped</dt><dd className="font-medium">{fmtDate(sh.shipped_at, false)}</dd></div> : null}
        </dl>
        {events.length > 0 && (
          <ul className="space-y-0 border-l-2 border-line pl-5">
            {events.map((e, i) => (
              <li key={i} className="relative pb-4 last:pb-0">
                <span className={`absolute -left-[27px] top-1 h-3 w-3 rounded-full border-2 border-surface ${i === 0 ? 'bg-accent' : 'bg-line'}`} />
                <p className={`text-sm font-medium ${i === 0 ? 'text-fg' : 'text-muted'}`}>{STATUS_META[e.stage]?.label || e.stage}{e.note ? ` – ${e.note}` : ''}</p>
                <p className="flex flex-wrap items-center gap-x-2 text-xs text-muted">
                  <span>{fmtDate(e.at)}</span>
                  {e.location && <span className="inline-flex items-center gap-1"><PinIcon className="h-3 w-3" /> {e.location}</span>}
                </p>
              </li>
            ))}
          </ul>
        )}
      </div>
    );
  }
  return (
    <div className="space-y-5">
      <dl className="grid grid-cols-2 gap-3 rounded-xl border border-line bg-subtle p-4 text-sm sm:grid-cols-4">
        <div><dt className="text-xs text-muted">Courier</dt><dd className="font-medium">{sh.courier || '—'}</dd></div>
        <div><dt className="text-xs text-muted">Tracking no.</dt><dd className="font-mono font-medium">{sh.tracking_number || '—'}</dd></div>
        <div><dt className="text-xs text-muted">Status</dt><dd className="font-medium text-accent-ink">{stepLabel(order.status, order.delivery_method)}</dd>{sh.shipped_at && <dd className="text-[11px] text-muted">Shipped {fmtDate(sh.shipped_at, false)}</dd>}</div>
        <div><dt className="text-xs text-muted">{order.delivered_at ? 'Delivered' : 'Estimated delivery'}</dt><dd className="font-medium">{order.delivered_at ? fmtDate(order.delivered_at) : sh.estimated_delivery ? fmtDate(sh.estimated_delivery, false) : orderEta(order)?.text || '—'}</dd></div>
      </dl>
      <ol className="grid grid-cols-4" aria-label="Shipping progress">
        {TRACK_STEPS.map((s, i) => {
          const done = current >= 0 && i <= current;
          return (
            <li key={s} className="relative flex flex-col items-center text-center" aria-current={i === current ? 'step' : undefined}>
              {i < TRACK_STEPS.length - 1 && <span aria-hidden="true" className={`absolute left-1/2 top-3.5 h-0.5 w-full ${current >= 0 && i < current ? 'bg-accent' : 'bg-line'}`} />}
              <span className={`relative z-10 flex h-7 w-7 items-center justify-center rounded-full border-2 ${done ? 'border-accent bg-accent text-on-accent' : 'border-line bg-surface text-faint'}`}>
                {s === 'delivered' ? <CheckIcon className="h-3.5 w-3.5" /> : <TruckIcon className="h-3.5 w-3.5" />}
              </span>
              <span className={`mt-2 text-[11px] font-semibold sm:text-xs ${done ? 'text-fg' : 'text-faint'}`}>{STATUS_META[s].label}</span>
            </li>
          );
        })}
      </ol>
      {events.length > 0 ? (
        <ul className="space-y-0 border-l-2 border-line pl-5">
          {events.map((e, i) => (
            <li key={i} className="relative pb-4 last:pb-0">
              <span className={`absolute -left-[27px] top-1 h-3 w-3 rounded-full border-2 border-surface ${i === 0 ? 'bg-accent' : 'bg-line'}`} />
              <p className={`text-sm font-medium ${i === 0 ? 'text-fg' : 'text-muted'}`}>{STATUS_META[e.stage]?.label || e.stage}{e.note ? ` – ${e.note}` : ''}</p>
              <p className="flex flex-wrap items-center gap-x-2 text-xs text-muted">
                <span>{fmtDate(e.at)}</span>
                {e.location && <span className="inline-flex items-center gap-1"><PinIcon className="h-3 w-3" /> {e.location}</span>}
              </p>
            </li>
          ))}
        </ul>
      ) : (
        <p className="text-sm text-muted">Tracking updates appear here once the parcel is handed over to the courier.</p>
      )}
    </div>
  );
}

const pill = 'inline-flex items-center whitespace-nowrap rounded-full px-2.5 py-1 text-xs font-semibold';
export function StatusBadge({ status, method }) {
  const m = STATUS_META[String(status).toLowerCase()] || { label: status, tone: 'bg-raised text-muted' };
  return <span className={`${pill} ${m.tone}`}>{stepLabel(String(status).toLowerCase(), method)}</span>;
}
export function PaymentBadge({ order }) {
  const m = PAYMENT_META[order?.payment_status] || { tone: 'bg-raised text-muted' };
  return <span className={`${pill} ${m.tone}`}>{paymentLabel(order)}</span>;
}
export function ReturnBadge({ status }) {
  const m = RETURN_META[status] || { label: status, tone: 'bg-raised text-muted' };
  return <span className={`${pill} ${m.tone}`}>{m.label}</span>;
}

const ACTOR = { customer: 'Customer', admin: 'Seller', system: 'System' };
/** Merged status log + transaction history (newest first) with timestamp and responsible party. */
export function ActivityLog({ order, admin = false }) {
  const rows = [
    ...(order.status_history || []).map((h) => ({ at: h.at, title: stepLabel(h.status, order.delivery_method), note: h.note, actor_type: h.actor_type, actor_name: h.actor_name, status: true })),
    ...(order.activity || []).map((a) => ({ at: a.at, title: a.message, actor_type: a.actor_type, actor_name: a.actor_name })),
  ].sort((a, b) => new Date(b.at) - new Date(a.at));
  if (!rows.length) return <p className="text-sm text-muted">No history yet.</p>;
  return (
    <ul className="divide-y divide-line-soft text-sm">
      {rows.map((r, i) => (
        <li key={i} className="flex gap-3 py-2.5">
          <span className={`mt-1.5 h-2 w-2 shrink-0 rounded-full ${r.status ? 'bg-accent' : 'bg-line'}`} />
          <div className="min-w-0 flex-1">
            <p className={r.status ? 'font-medium' : 'text-fg'}>{r.status ? `Status: ${r.title}` : r.title}{r.status && r.note ? <span className="font-normal text-muted"> – {r.note}</span> : null}</p>
            <p className="text-xs text-muted">
              {fmtDate(r.at)} · {admin ? `${ACTOR[r.actor_type] || 'System'}${r.actor_name && r.actor_type !== 'system' ? `: ${r.actor_name}` : ''}` : r.actor_type === 'customer' ? 'You' : 'HEXORA TECH'}
            </p>
          </div>
        </li>
      ))}
    </ul>
  );
}
