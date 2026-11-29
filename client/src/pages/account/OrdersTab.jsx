import { useMemo, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { OrdersAPI } from '../../lib/api';
import { useLoad } from '../../lib/useLoad';
import { peso, imgSrc } from '../../lib/format';
import { Spinner, EmptyState } from '../../components/PageHeader';
import OrderTimeline, { StatusBadge } from '../../components/OrderTimeline';
import { STATUS_META, PAY_LABEL } from '../../lib/orderStatus';
import { canReceive, useCancelOrder } from '../../lib/orderActions';
import { useReceive } from '../Orders';
import { TabHeader, ErrorBox } from './AccountLayout';
import { OrdersIcon, SearchIcon, ChevronDown, StoreIcon, TruckIcon, BoxIcon, StarIcon, CheckBadgeIcon } from '../../components/Icons';

const FILTERS = ['all', 'active', 'preparing', 'ready', 'delivered', 'completed', 'cancelled'];
const date = (d) => new Date(d).toLocaleDateString('en-PH', { month: 'short', day: 'numeric', year: 'numeric' });

/** Dashboard → Orders: status filter, search, cancel, step-by-step tracking. */
export default function OrdersTab() {
  const [params, setParams] = useSearchParams();
  const status = FILTERS.includes(params.get('status')) ? params.get('status') : 'all';
  const [q, setQ] = useState('');
  const [openId, setOpenId] = useState(params.get('order') || null);
  const { data: orders, setData, error, reload } = useLoad(() => OrdersAPI.list());

  const replace = (o) => o && setData((list) => list.map((x) => (x.order_number === o.order_number ? { ...x, ...o } : x)));
  const { cancel, cancelling } = useCancelOrder(replace);
  const { receive, busy } = useReceive(replace);

  const counts = useMemo(() => {
    const c = { all: orders?.length || 0 };
    (orders || []).forEach((o) => (c[o.status] = (c[o.status] || 0) + 1));
    return c;
  }, [orders]);

  const shown = useMemo(() => {
    const term = q.trim().toLowerCase();
    return (orders || []).filter(
      (o) =>
        (status === 'all' || o.status === status) &&
        (!term || o.order_number.toLowerCase().includes(term) || o.items.some((i) => i.product_name.toLowerCase().includes(term)))
    );
  }, [orders, status, q]);

  const setStatus = (s) => {
    const next = new URLSearchParams(params);
    if (s === 'all') next.delete('status');
    else next.set('status', s);
    next.delete('order');
    setParams(next, { replace: true });
  };

  if (error && !orders) return <ErrorBox message={error} onRetry={reload} />;
  if (!orders) return <Spinner label="Loading orders…" />;

  return (
    <>
      <TabHeader title="My orders" text="Track deliveries, cancel new orders and confirm what you've received." />

      <div className="card mb-5 p-3">
        <div className="flex flex-col gap-3 md:flex-row md:items-center">
          <div className="-mx-1 flex flex-1 gap-1 overflow-x-auto px-1" role="tablist" aria-label="Filter by status">
            {FILTERS.map((f) => (
              <button
                key={f}
                role="tab"
                aria-selected={status === f}
                onClick={() => setStatus(f)}
                className={`flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-lg px-3 py-2 text-sm font-medium transition-colors ${status === f ? 'bg-primary text-on-primary' : 'text-muted hover:bg-raised hover:text-fg'}`}
              >
                {f === 'all' ? 'All' : STATUS_META[f].label}
                <span className={`rounded-full px-1.5 text-[11px] ${status === f ? 'bg-white/20' : 'bg-raised'}`}>{counts[f] || 0}</span>
              </button>
            ))}
          </div>
          <label className="relative md:w-64">
            <span className="sr-only">Search orders</span>
            <SearchIcon className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-faint" />
            <input className="field h-10 pl-9 text-sm" placeholder="Search order no. or product" value={q} onChange={(e) => setQ(e.target.value)} />
          </label>
        </div>
      </div>

      {orders.length === 0 ? (
        <EmptyState icon={OrdersIcon} title="No orders yet" text="When you place an order, you can track it here step by step." action={{ to: '/products', label: 'Start shopping' }} />
      ) : shown.length === 0 ? (
        <div className="card px-6 py-12 text-center text-sm text-muted">No orders match your filter{q && <> or “{q}”</>}.</div>
      ) : (
        <ul className="space-y-4">
          {shown.map((o) => {
            const expanded = openId === o.order_number;
            return (
              <li key={o.order_number} className="card overflow-hidden">
                <div className="flex flex-wrap items-center gap-x-6 gap-y-2 border-b border-line bg-subtle px-5 py-3 text-sm">
                  <span className="font-mono font-semibold">{o.order_number}</span>
                  <span className="text-muted">{date(o.created_at)}</span>
                  <span className="flex items-center gap-1.5 text-muted">
                    {o.delivery_method === 'pickup' ? <StoreIcon className="h-4 w-4" /> : <TruckIcon className="h-4 w-4" />}
                    {o.delivery_method === 'pickup' ? 'Store pick-up' : 'Delivery'} · {PAY_LABEL[o.payment_method]}
                  </span>
                  <span className="ml-auto"><StatusBadge status={o.status} /></span>
                </div>
                <div className="flex flex-col gap-4 p-5 sm:flex-row sm:items-center">
                  <ul className="min-w-0 flex-1 space-y-3">
                    {o.items.slice(0, expanded ? undefined : 2).map((it) => (
                      <li key={it.product_id} className="flex items-center gap-3">
                        <span className="media-thumb h-14 w-14 shrink-0 p-1"><img src={imgSrc(it)} alt="" /></span>
                        <div className="min-w-0 flex-1">
                          <Link to={`/product/${it.product_id}`} className="line-clamp-1 text-sm font-medium hover:text-primary-ink">{it.product_name}</Link>
                          <p className="text-xs text-muted">{it.quantity} × {peso(it.price)}</p>
                          {o.status === 'completed' && (
                            (o.reviewed_product_ids || []).includes(it.product_id) ? (
                              <span className="inline-flex items-center gap-1 text-xs font-medium text-success"><CheckBadgeIcon className="h-3.5 w-3.5" /> Reviewed</span>
                            ) : (
                              <Link to={`/product/${it.product_id}#reviews`} className="inline-flex items-center gap-1 text-xs font-medium text-primary-ink hover:text-primary-hover"><StarIcon className="h-3.5 w-3.5" /> Write a review</Link>
                            )
                          )}
                        </div>
                      </li>
                    ))}
                    {!expanded && o.items.length > 2 && <li className="text-xs text-muted">+ {o.items.length - 2} more item(s)</li>}
                  </ul>
                  <div className="flex shrink-0 flex-col gap-2 sm:w-48 sm:items-end">
                    <p className="text-xs text-muted">Order total</p>
                    <p className="font-display text-xl font-semibold">{peso(o.total)}</p>
                    <div className="mt-1 grid w-full grid-cols-2 gap-2 sm:grid-cols-1">
                      <button type="button" onClick={() => setOpenId(expanded ? null : o.order_number)} aria-expanded={expanded} className="btn btn-primary h-9 text-sm">
                        {expanded ? 'Hide tracking' : 'Track order'} <ChevronDown className={`h-4 w-4 transition-transform ${expanded ? 'rotate-180' : ''}`} />
                      </button>
                      {o.status === 'active' && (
                        <button type="button" onClick={() => cancel(o.order_number)} disabled={cancelling === o.order_number} className="btn btn-danger-outline h-9 text-sm">
                          {cancelling === o.order_number ? 'Cancelling…' : 'Cancel order'}
                        </button>
                      )}
                      {canReceive(o.status) && (
                        <button type="button" onClick={() => receive(o.order_number)} disabled={busy === o.order_number} className="btn btn-secondary h-9 text-sm">
                          <BoxIcon className="h-4 w-4" /> {busy === o.order_number ? 'Updating…' : 'Order received'}
                        </button>
                      )}
                      <Link to={`/orders/${encodeURIComponent(o.order_number)}`} className="btn btn-secondary h-9 text-sm">Details</Link>
                    </div>
                  </div>
                </div>
                {expanded && (
                  <div className="border-t border-line px-5 py-6">
                    <OrderTimeline order={o} />
                    {o.delivery_method !== 'pickup' && (
                      <p className="mt-5 text-xs text-muted">Delivering to {[o.delivery_address, o.delivery_city, o.delivery_province].filter(Boolean).join(', ')}{o.preferred_delivery_time ? ` · Preferred time: ${o.preferred_delivery_time}` : ''}</p>
                    )}
                  </div>
                )}
              </li>
            );
          })}
        </ul>
      )}
    </>
  );
}
