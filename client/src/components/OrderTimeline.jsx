import { ORDER_STEPS, STATUS_META, stepLabel } from '../lib/orderStatus';
import { CheckIcon, CloseIcon } from './Icons';

const when = (d) => (d ? new Date(d).toLocaleString('en-PH', { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' }) : '');

/** Step-by-step order tracking (Order placed → Preparing → Ready → Delivered → Completed). */
export default function OrderTimeline({ order, compact = false }) {
  const history = Object.fromEntries((order.status_history || []).map((h) => [h.status, h.at]));
  history.active = history.active || order.created_at;
  if (order.status === 'cancelled') {
    return (
      <div className="flex items-start gap-3 rounded-xl border border-danger-line bg-danger-soft p-4 text-sm">
        <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-danger text-on-primary"><CloseIcon className="h-4 w-4" /></span>
        <div>
          <p className="font-semibold text-danger">Order cancelled</p>
          <p className="text-muted">{order.cancellation_reason || 'This order was cancelled.'} {order.cancelled_at && `· ${when(order.cancelled_at)}`}</p>
        </div>
      </div>
    );
  }
  const current = ORDER_STEPS.indexOf(order.status);
  return (
    <ol className={`grid gap-0 ${compact ? 'grid-cols-5' : 'grid-cols-1 sm:grid-cols-5'}`} aria-label="Order tracking">
      {ORDER_STEPS.map((s, i) => {
        const done = i <= current;
        const active = i === current;
        return (
          <li key={s} className={`relative flex gap-3 pb-6 last:pb-0 ${compact ? 'flex-col items-center pb-0 text-center' : 'sm:flex-col sm:items-center sm:pb-0 sm:text-center'}`} aria-current={active ? 'step' : undefined}>
            {/* connector */}
            {i < ORDER_STEPS.length - 1 && (
              <span aria-hidden="true" className={`absolute ${compact ? 'left-1/2 top-4 h-0.5 w-full' : 'left-4 top-8 h-[calc(100%-2rem)] w-0.5 sm:left-1/2 sm:top-4 sm:h-0.5 sm:w-full'} ${i < current ? 'bg-primary' : 'bg-line'}`} />
            )}
            <span className={`relative z-10 flex h-8 w-8 shrink-0 items-center justify-center rounded-full border-2 text-xs font-semibold ${done ? 'border-primary bg-primary text-on-primary' : 'border-line bg-surface text-faint'} ${active ? 'ring-4 ring-primary-soft' : ''}`}>
              {done ? <CheckIcon className="h-4 w-4" /> : i + 1}
            </span>
            <div className={compact ? 'mt-2' : 'sm:mt-2.5'}>
              <p className={`text-xs font-semibold sm:text-[13px] ${done ? 'text-fg' : 'text-faint'}`}>{stepLabel(s, order.delivery_method)}</p>
              {!compact && <p className="text-[11px] text-muted">{history[s] ? when(history[s]) : active ? STATUS_META[s].desc : ''}</p>}
            </div>
          </li>
        );
      })}
    </ol>
  );
}

export function StatusBadge({ status }) {
  const m = STATUS_META[String(status).toLowerCase()] || { label: status, tone: 'bg-raised text-muted' };
  return <span className={`inline-flex items-center rounded-full px-2.5 py-1 text-xs font-semibold ${m.tone}`}>{m.label}</span>;
}
