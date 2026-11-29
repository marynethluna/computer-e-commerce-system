import { Link } from 'react-router-dom';
import { AccountAPI } from '../../lib/api';
import { useLoad } from '../../lib/useLoad';
import { useSession } from '../../context/SessionContext';
import { useChat } from '../../context/ChatContext';
import { peso, imgSrc } from '../../lib/format';
import { Spinner } from '../../components/PageHeader';
import OrderTimeline, { StatusBadge } from '../../components/OrderTimeline';
import { TabHeader, ErrorBox } from './AccountLayout';
import { OrdersIcon, ClockIcon, BoxIcon, TruckIcon, CheckBadgeIcon, CheckIcon, CloseIcon, ChatIcon, WrenchIcon, StarIcon, ArrowRight } from '../../components/Icons';

const COUNTERS = [
  { key: 'total', label: 'Total orders', icon: OrdersIcon, tone: 'text-fg bg-raised' },
  { key: 'active', label: 'Active', icon: ClockIcon, tone: 'text-primary-ink bg-primary-soft' },
  { key: 'preparing', label: 'Preparing', icon: BoxIcon, tone: 'text-warning bg-warning/15' },
  { key: 'ready', label: 'Ready', icon: TruckIcon, tone: 'text-primary-ink bg-primary-soft' },
  { key: 'delivered', label: 'Delivered', icon: CheckBadgeIcon, tone: 'text-success bg-success-soft' },
  { key: 'completed', label: 'Completed', icon: CheckIcon, tone: 'text-success bg-success-soft' },
  { key: 'cancelled', label: 'Cancelled', icon: CloseIcon, tone: 'text-danger bg-danger-soft' },
];

/** Dashboard → Overview: order counters, current order, support overview. */
export default function Overview() {
  const { user } = useSession();
  const chat = useChat();
  const { data, error, reload } = useLoad(() => AccountAPI.overview());
  if (error && !data) return <ErrorBox message={error} onRetry={reload} />;
  if (!data) return <Spinner label="Loading overview…" />;
  const o = data.currentOrder;
  const s = data.support;

  return (
    <>
      <TabHeader title={`Hi, ${user?.first_name || 'there'}!`} text="Here's what's happening with your orders and requests." />

      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4 xl:grid-cols-7">
        {COUNTERS.map((c) => (
          <Link key={c.key} to={c.key === 'total' ? '/account/orders' : `/account/orders?status=${c.key}`} className="card group p-4 transition-colors hover:border-primary-soft-line">
            <span className={`flex h-9 w-9 items-center justify-center rounded-lg ${c.tone}`}><c.icon className="h-[18px] w-[18px]" /></span>
            <p className="mt-3 font-display text-2xl font-semibold">{data.counts[c.key] ?? 0}</p>
            <p className="text-xs font-medium text-muted group-hover:text-fg">{c.label}</p>
          </Link>
        ))}
      </div>

      <div className="mt-6 grid grid-cols-1 gap-6 xl:grid-cols-[minmax(0,1fr)_320px]">
        <section className="card p-5 sm:p-6" aria-labelledby="current-h">
          <div className="mb-5 flex items-center justify-between gap-3">
            <h2 id="current-h" className="text-lg font-semibold">Current order</h2>
            {o && <StatusBadge status={o.status} />}
          </div>
          {o ? (
            <>
              <div className="mb-5 flex flex-wrap items-center gap-4">
                <div className="flex -space-x-3">
                  {o.items.slice(0, 3).map((it) => (
                    <span key={it.product_id} className="media-thumb h-14 w-14 border-2 border-surface p-1"><img src={imgSrc(it)} alt="" /></span>
                  ))}
                </div>
                <div className="min-w-0 flex-1">
                  <p className="font-mono text-sm font-semibold">{o.order_number}</p>
                  <p className="truncate text-sm text-muted">{o.items.map((i) => i.product_name).join(', ')}</p>
                </div>
                <p className="font-display text-lg font-semibold">{peso(o.total)}</p>
              </div>
              <OrderTimeline order={o} compact />
              <div className="mt-6 flex flex-wrap gap-2">
                <Link to={`/account/orders?order=${encodeURIComponent(o.order_number)}`} className="btn btn-primary h-10 px-4 text-sm">Track order</Link>
                <Link to={`/orders/${encodeURIComponent(o.order_number)}`} className="btn btn-secondary h-10 px-4 text-sm">View details</Link>
              </div>
            </>
          ) : (
            <div className="flex flex-col items-center rounded-xl border border-dashed border-line px-6 py-10 text-center">
              <OrdersIcon className="h-8 w-8 text-faint" />
              <p className="mt-3 font-medium">No orders in progress</p>
              <p className="mt-1 text-sm text-muted">Ready for an upgrade? Browse GPUs, CPUs and gaming gear.</p>
              <Link to="/products" className="btn btn-primary mt-5 h-10 px-5 text-sm">Shop now</Link>
            </div>
          )}
        </section>

        <section className="card p-5 sm:p-6" aria-labelledby="support-h">
          <h2 id="support-h" className="mb-4 text-lg font-semibold">Support overview</h2>
          <ul className="space-y-3 text-sm">
            <li className="flex items-center gap-3">
              <span className="flex h-9 w-9 items-center justify-center rounded-lg bg-primary-soft text-primary-ink"><WrenchIcon className="h-[18px] w-[18px]" /></span>
              <span className="flex-1">Open tickets</span>
              <span className="font-semibold">{s.openTickets}<span className="font-normal text-muted"> / {s.totalTickets}</span></span>
            </li>
            <li className="flex items-center gap-3">
              <span className="flex h-9 w-9 items-center justify-center rounded-lg bg-warning/15 text-warning"><BoxIcon className="h-[18px] w-[18px]" /></span>
              <span className="flex-1">Pending returns</span>
              <span className="font-semibold">{s.pendingReturns}<span className="font-normal text-muted"> / {s.totalReturns}</span></span>
            </li>
            <li className="flex items-center gap-3">
              <span className="flex h-9 w-9 items-center justify-center rounded-lg bg-success-soft text-success"><StarIcon className="h-[18px] w-[18px]" /></span>
              <span className="flex-1">Feedback sent</span>
              <span className="font-semibold">{s.feedback}</span>
            </li>
            <li className="flex items-center gap-3">
              <span className="flex h-9 w-9 items-center justify-center rounded-lg bg-raised text-fg"><ChatIcon className="h-[18px] w-[18px]" /></span>
              <span className="flex-1">Chat messages</span>
              <span className="font-semibold">{s.chatMessages}</span>
            </li>
          </ul>
          <div className="mt-5 grid grid-cols-2 gap-2">
            <Link to="/account/support?new=ticket" className="btn btn-secondary h-10 text-sm">New ticket</Link>
            <button type="button" onClick={chat.open} className="btn btn-secondary h-10 text-sm">Live chat</button>
          </div>
          <Link to="/account/support" className="mt-3 flex items-center justify-center gap-1 text-sm font-medium text-primary-ink hover:text-primary-hover">View request history <ArrowRight className="h-4 w-4" /></Link>
        </section>
      </div>
    </>
  );
}
