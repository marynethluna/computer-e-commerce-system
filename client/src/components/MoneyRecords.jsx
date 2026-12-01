import { peso } from '../lib/format';
import { PAY_LABEL, PAYMENT_RECORD_META, PROVIDER_META, REFUND_META, REFUND_STEPS, REFUND_METHODS, fmtDate } from '../lib/orderStatus';
import { CheckIcon } from './Icons';

/**
 * Payment and refund records of an order – the same records for the customer and the admin
 * (`admin` shows who confirmed / processed them; the customer API already masks admin names).
 */
const Pill = ({ tone, children }) => <span className={`inline-flex items-center rounded-full px-2 py-0.5 text-[11px] font-semibold ${tone}`}>{children}</span>;

export function ProviderTag({ payment }) {
  if (payment.simulated || payment.provider === 'simulated')
    return <span className="rounded border border-dashed border-warning px-1.5 py-px font-mono text-[10px] font-bold uppercase tracking-wider text-warning" title={PROVIDER_META.simulated.hint}>Simulated</span>;
  return <span className="text-[11px] text-muted" title={PROVIDER_META[payment.provider]?.hint}>{PROVIDER_META[payment.provider]?.label}</span>;
}

function History({ rows, admin }) {
  if (!rows?.length) return null;
  return (
    <details className="group mt-2">
      <summary className="cursor-pointer list-none text-[11px] font-medium text-accent-ink [&::-webkit-details-marker]:hidden">
        <span className="group-open:hidden">Show history ({rows.length})</span>
        <span className="hidden group-open:inline">Hide history</span>
      </summary>
      <ol className="mt-2 space-y-1.5 border-l border-line pl-3">
        {rows.map((h, i) => (
          <li key={i} className="text-[11px]">
            <span className="font-medium text-fg">{PAYMENT_RECORD_META[h.status]?.label || REFUND_META[h.status]?.label || h.status}</span>
            <span className="text-muted"> · {fmtDate(h.at)}{admin && h.actor_name ? ` · ${h.actor_name}` : ''}</span>
            {h.note && <p className="text-muted">{h.note}</p>}
          </li>
        ))}
      </ol>
    </details>
  );
}

export function PaymentRecords({ payments = [], admin = false, empty = null }) {
  if (!payments.length) return empty;
  return (
    <ul className="space-y-2.5">
      {payments.map((p) => {
        const meta = PAYMENT_RECORD_META[p.status] || {};
        return (
          <li key={p.id} className={`rounded-lg border p-3 text-xs ${p.simulated ? 'border-dashed border-warning/60 bg-warning/5' : 'border-line'}`}>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="flex items-center gap-2 font-semibold text-fg">{PAY_LABEL[p.method] || p.method} · {peso(p.amount)} {p.provider !== 'cod' && <ProviderTag payment={p} />}</span>
              <Pill tone={meta.tone}>{meta.label || p.status}</Pill>
            </div>
            <dl className="mt-1.5 grid grid-cols-[auto_1fr] gap-x-3 gap-y-0.5 text-muted">
              {p.reference && <><dt>Reference</dt><dd className="break-all font-mono text-fg">{p.reference}</dd></>}
              <dt>Submitted</dt><dd>{fmtDate(p.submitted_at)}</dd>
              {p.paid_at && <><dt>{p.method === 'cod' ? 'Collected' : 'Confirmed'}</dt><dd>{fmtDate(p.paid_at)}{admin && p.confirmed_by?.name ? ` · ${p.confirmed_by.name}` : ''}</dd></>}
              {p.refunded_amount > 0 && <><dt>Refunded</dt><dd className="font-medium text-fg">{peso(p.refunded_amount)} of {peso(p.amount)}</dd></>}
              {p.failure_reason && <><dt>Reason</dt><dd className="text-danger">{p.failure_reason}</dd></>}
            </dl>
            {p.simulated && <p className="mt-1.5 text-[11px] text-warning">Demo simulator – no money was moved.</p>}
            <History rows={p.history} admin={admin} />
          </li>
        );
      })}
    </ul>
  );
}

function RefundProgress({ r }) {
  if (['rejected'].includes(r.status)) return null;
  const at = { requested: r.requested_at, approved: r.approved_at, processing: r.processing_at, completed: r.completed_at };
  const reached = r.status === 'failed' ? REFUND_STEPS.indexOf('processing') : r.status === 'under_review' ? 0 : REFUND_STEPS.indexOf(r.status);
  return (
    <ol className="mt-2.5 grid grid-cols-4 gap-1" aria-label="Refund progress">
      {REFUND_STEPS.map((s, i) => {
        const done = i <= reached;
        return (
          <li key={s} className="min-w-0">
            <span className={`block h-1 rounded-full ${done ? (r.status === 'failed' && i === reached ? 'bg-danger' : 'bg-accent') : 'bg-raised'}`} />
            <span className={`mt-1 flex items-center gap-0.5 truncate text-[10px] ${done ? 'font-medium text-fg' : 'text-faint'}`}>
              {done && (i < reached || r.status === 'completed') && <CheckIcon className="h-2.5 w-2.5 shrink-0" />}
              {s === 'requested' && r.status === 'under_review' ? 'Under review' : REFUND_META[s].label.replace('Refund ', '').replace(/^./, (c) => c.toUpperCase())}
            </span>
            {at[s] && done && <span className="block truncate text-[10px] text-faint">{fmtDate(at[s], false)}</span>}
          </li>
        );
      })}
    </ol>
  );
}

export function RefundRecords({ refunds = [], admin = false, actions = null }) {
  if (!refunds.length) return null;
  return (
    <ul className="space-y-2.5">
      {refunds.map((r) => {
        const meta = REFUND_META[r.status] || {};
        return (
          <li key={r.id} className="rounded-lg border border-line p-3 text-xs">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="font-semibold text-fg">{peso(r.amount)} <span className="font-mono font-normal text-muted">{r.refund_number}</span></span>
              <Pill tone={meta.tone}>{meta.label || r.status}</Pill>
            </div>
            <p className="mt-1 text-muted">{r.source === 'return' ? 'Return refund' : r.source === 'adjustment' ? 'Partial refund' : 'Cancellation refund'} · {r.reason}</p>
            <RefundProgress r={r} />
            <dl className="mt-2 grid grid-cols-[auto_1fr] gap-x-3 gap-y-0.5 text-muted">
              <dt>To</dt><dd className="text-fg">{REFUND_METHODS[r.method] || PAY_LABEL[r.method] || r.method}{admin && r.payout_account ? ` · ${r.payout_account}` : ''}</dd>
              {r.original_payment_reference && <><dt>Paid with ref</dt><dd className="break-all font-mono">{r.original_payment_reference}</dd></>}
              {r.refund_reference && <><dt>Refund ref</dt><dd className="break-all font-mono text-fg">{r.refund_reference}</dd></>}
              {r.completed_at && <><dt>Completed</dt><dd>{fmtDate(r.completed_at)}</dd></>}
              {admin && r.processed_by?.name && <><dt>Handled by</dt><dd>{r.processed_by.name}</dd></>}
            </dl>
            {r.status === 'rejected' && r.rejection_reason && <p className="mt-1.5 rounded bg-danger-soft px-2 py-1 text-danger">{r.rejection_reason}</p>}
            {r.status === 'failed' && (r.failure_reason || !admin) && <p className="mt-1.5 rounded bg-danger-soft px-2 py-1 text-danger">{r.failure_reason || 'The transfer could not be completed – we will retry shortly.'}</p>}
            {!admin && ['approved', 'processing'].includes(r.status) && <p className="mt-1.5 text-muted">Refunds usually arrive within 3–5 business days after processing.</p>}
            {actions && actions(r)}
            <History rows={r.history} admin={admin} />
          </li>
        );
      })}
    </ul>
  );
}
