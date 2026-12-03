import { useId } from 'react';
import { Stars as RatingStars } from '../components/Rating';
import { SearchIcon } from '../components/Icons';
import { peso } from '../lib/format';

export const money = (v) => peso(v || 0).replace(/\.00$/, '');
export const dt = (d, withTime = true) =>
  d ? new Date(d).toLocaleString('en-PH', { month: 'short', day: 'numeric', year: 'numeric', ...(withTime ? { hour: 'numeric', minute: '2-digit' } : {}) }) : '—';
export const ago = (d) => {
  const s = (Date.now() - new Date(d).getTime()) / 1000;
  if (s < 60) return 'just now';
  if (s < 3600) return `${Math.floor(s / 60)}m ago`;
  if (s < 86400) return `${Math.floor(s / 3600)}h ago`;
  if (s < 604800) return `${Math.floor(s / 86400)}d ago`;
  return dt(d, false);
};

export function PageTitle({ title, text, actions }) {
  return (
    <div className="mb-6 flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
      <div>
        <h1 className="text-2xl font-semibold">{title}</h1>
        {text && <p className="mt-1 text-sm text-muted">{text}</p>}
      </div>
      {actions && <div className="flex flex-wrap gap-2">{actions}</div>}
    </div>
  );
}

const TONES = {
  primary: 'bg-primary-soft text-primary-ink',
  success: 'bg-success-soft text-success',
  warning: 'bg-warning/15 text-warning',
  danger: 'bg-danger-soft text-danger',
  neutral: 'bg-raised text-muted',
};
/** KPI card. `hintOnHover` keeps the card clean: the hint is not printed under the value, it pops up on hover / keyboard focus. */
/** "4 completed & paid · 1 in progress" – what happened to the orders placed in a period (server: placedBreakdown). */
export const placedHint = (p, lead) => [lead, p?.completed ? `${p.completed} completed & paid` : '', p?.open ? `${p.open} in progress` : '', p?.refunded ? `${p.refunded} refunded` : ''].filter(Boolean).join(' · ');

export function StatCard({ label, value, icon: Icon, tone = 'primary', hint, onClick, active, hintOnHover = false }) {
  const tipId = useId();
  const Tag = onClick ? 'button' : 'div';
  const floating = hintOnHover && hint;
  const card = (
    <Tag type={onClick ? 'button' : undefined} onClick={onClick} tabIndex={floating && !onClick ? 0 : undefined} aria-describedby={floating ? tipId : undefined} className={`card flex h-full w-full min-w-0 items-start gap-3 overflow-hidden p-4 text-left ${onClick ? 'transition-colors hover:border-primary-soft-line' : ''} ${floating ? 'cursor-help transition-colors hover:border-primary-soft-line focus:outline-none focus-visible:ring-2 focus-visible:ring-primary' : ''} ${active ? 'border-primary ring-1 ring-primary' : ''}`}>
      {Icon && <span className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-xl ${TONES[tone]}`}><Icon className="h-[18px] w-[18px]" /></span>}
      <div className="min-w-0">
        <p className="truncate text-xs font-medium text-muted">{label}</p>
        <p className="mt-0.5 whitespace-nowrap font-display text-xl font-semibold leading-tight tabular-nums 2xl:text-2xl">{value}</p>
        {hint && !floating && <p className="text-[11px] leading-snug text-faint" title={typeof hint === 'string' ? hint : undefined}>{hint}</p>}
      </div>
    </Tag>
  );
  if (!floating) return card;
  return (
    <div className="group relative h-full min-w-0">
      {card}
      <div id={tipId} role="tooltip" className="pointer-events-none invisible absolute left-0 right-0 top-full z-30 mt-1.5 rounded-lg border border-line bg-surface px-3 py-2 text-xs leading-snug text-fg opacity-0 shadow-lg transition-opacity duration-150 group-focus-within:visible group-focus-within:opacity-100 group-hover:visible group-hover:opacity-100">{hint}</div>
    </div>
  );
}

const STATUS_TONE = {
  active: 'primary', preparing: 'warning', ready: 'primary', delivered: 'success', completed: 'success', cancelled: 'danger',
  open: 'primary', in_progress: 'warning', resolved: 'success', closed: 'neutral',
  pending: 'warning', approved: 'success', denied: 'danger', refunded: 'success', rejected: 'danger',
  ready_to_ship: 'warning', shipped: 'primary', in_transit: 'primary', out_for_delivery: 'primary',
  submitted: 'warning', under_review: 'primary', awaiting_shipment: 'warning', returned: 'primary', refund_processing: 'warning',
  inactive: 'neutral', yes: 'success', no: 'neutral',
};
const STATUS_LABEL = { active: 'Active', in_progress: 'In progress' };
export function Badge({ status, children, tone }) {
  const t = tone || STATUS_TONE[status] || 'neutral';
  const has = children !== undefined && children !== null && children !== false && children !== ''; // 0 is a real value (e.g. stock 0)
  return <span className={`inline-flex items-center whitespace-nowrap rounded-full px-2.5 py-0.5 text-xs font-semibold ${has ? '' : 'capitalize'} ${TONES[t]}`}>{has ? children : STATUS_LABEL[status] || String(status).replace('_', ' ')}</span>;
}

export function Toolbar({ children }) {
  return <div className="card mb-4 flex flex-col gap-3 p-3 md:flex-row md:flex-wrap md:items-center">{children}</div>;
}
export function SearchBox({ value, onChange, placeholder = 'Search…', className = '' }) {
  return (
    <label className={`relative min-w-0 flex-1 md:max-w-sm ${className}`}>
      <span className="sr-only">{placeholder}</span>
      <SearchIcon className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-faint" />
      <input type="search" className="field h-10 pl-9 text-sm" placeholder={placeholder} value={value} onChange={(e) => onChange(e.target.value)} />
    </label>
  );
}
export function Select({ value, onChange, children, label, className = '' }) {
  return (
    <select aria-label={label} className={`field h-10 w-full cursor-pointer py-0 text-sm md:w-auto ${className}`} value={value} onChange={(e) => onChange(e.target.value)}>
      {children}
    </select>
  );
}
export function Tabs({ value, onChange, items }) {
  return (
    <div className="scrollbar-none -mx-1 flex gap-1 overflow-x-auto px-1" role="tablist">
      {items.map(([k, l, n]) => (
        <button key={k} role="tab" aria-selected={value === k} onClick={() => onChange(k)} className={`flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-lg px-3 py-2 text-sm font-medium transition-colors ${value === k ? 'bg-primary text-on-primary' : 'text-muted hover:bg-raised hover:text-fg'}`}>
          {l}
          {n != null && <span className={`rounded-full px-1.5 text-[11px] ${value === k ? 'bg-white/20' : 'bg-raised'}`}>{n}</span>}
        </button>
      ))}
    </div>
  );
}

/** Responsive table: horizontal scroll on small screens. */
export function Table({ head, children, empty, colSpan }) {
  return (
    <div className="card overflow-hidden">
      <div className="overflow-x-auto">
        <table className="w-full min-w-[720px] text-left text-sm">
          <thead className="border-b border-line bg-subtle text-xs uppercase tracking-wider text-muted">
            <tr>{head.map((h, i) => <th key={i} scope="col" className={`whitespace-nowrap px-4 py-3 font-semibold ${typeof h === 'object' && h?.className ? h.className : ''}`}>{typeof h === 'object' && h?.label != null ? h.label : h}</th>)}</tr>
          </thead>
          <tbody className="divide-y divide-line">
            {children}
            {empty && (
              <tr>
                <td colSpan={colSpan || head.length} className="px-4 py-14 text-center text-sm text-muted">{empty}</td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}
export const td = 'px-3 py-3 align-middle first:pl-4 last:pr-4';

/** Shared dialog (also used by the storefront order screens). */
export { default as Modal } from '../components/Modal';

export function Toggle({ checked, onChange, label, hint }) {
  return (
    <label className="flex cursor-pointer items-center justify-between gap-4 rounded-xl border border-line px-4 py-3">
      <span>
        <span className="block text-sm font-medium">{label}</span>
        {hint && <span className="block text-xs text-muted">{hint}</span>}
      </span>
      <span className="relative inline-flex shrink-0">
        <input type="checkbox" className="peer sr-only" checked={checked} onChange={(e) => onChange(e.target.checked)} />
        <span className="h-6 w-11 rounded-full bg-line transition-colors peer-checked:bg-primary peer-focus-visible:ring-2 peer-focus-visible:ring-primary peer-focus-visible:ring-offset-2" />
        <span className="absolute left-0.5 top-0.5 h-5 w-5 rounded-full bg-white shadow transition-transform peer-checked:translate-x-5" />
      </span>
    </label>
  );
}

export function Pager({ page, pages, onPage }) {
  if (pages <= 1) return null;
  return (
    <div className="mt-4 flex items-center justify-between text-sm">
      <span className="text-muted">Page {page} of {pages}</span>
      <div className="flex gap-2">
        <button type="button" disabled={page <= 1} onClick={() => onPage(page - 1)} className="btn btn-secondary h-9 px-3 text-sm">Previous</button>
        <button type="button" disabled={page >= pages} onClick={() => onPage(page + 1)} className="btn btn-secondary h-9 px-3 text-sm">Next</button>
      </div>
    </div>
  );
}

export function Loading({ label = 'Loading…' }) {
  return (
    <div role="status" className="flex items-center justify-center gap-3 py-20 text-sm text-muted">
      <span className="h-5 w-5 animate-spin rounded-full border-2 border-line border-t-primary" /> {label}
    </div>
  );
}

/** Admin star row – same fractional fill as the storefront (4.5 → four and a half stars). */
export function Stars({ value, size = 'h-3.5 w-3.5' }) {
  return <RatingStars value={value} className={size} />;
}

export function Card({ title, actions, children, className = '', bodyClass = 'p-5' }) {
  return (
    <section className={`card min-w-0 ${className}`}>
      {(title || actions) && (
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-line px-5 py-3.5">
          {title && <h2 className="font-semibold">{title}</h2>}
          {actions}
        </div>
      )}
      <div className={bodyClass}>{children}</div>
    </section>
  );
}
