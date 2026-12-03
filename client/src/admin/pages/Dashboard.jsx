import { Link } from 'react-router-dom';
import { AdminAPI } from '../../lib/api';
import { useLoad } from '../../lib/useLoad';
import { useAdmin } from '../AdminContext';
import { imgSrc } from '../../lib/format';
import Chart from '../charts';
import { PageTitle, StatCard, Card, Badge, Loading, Stars, money, ago, placedHint } from '../ui';
import { CashIcon, OrdersIcon, UsersIcon, ClockIcon, ReturnIcon, TruckIcon, StoreIcon, ArrowRight } from '../../components/Icons';
import { STATUS_META } from '../../lib/orderStatus';

/** Order status → admin Orders section (7-section workflow). */
const SECTION_OF = { pending: 'new', preparing: 'preparing', ready_to_ship: 'ready', shipped: 'shipping', in_transit: 'shipping', out_for_delivery: 'shipping', delivered: 'delivered', completed: 'delivered', cancelled: 'cancelled' };
const colorOf = (s) => STATUS_META[s]?.color || 'var(--hx-line)';

export default function Dashboard() {
  const { admin } = useAdmin();
  const { data, error, reload } = useLoad(() => AdminAPI.dashboard(), [], { admin: true, live: ['orders', 'payments', 'refunds', 'return_requests', 'users', 'products', 'feedback', 'reviews'] });
  if (error && !data) return <div className="card p-10 text-center text-sm text-danger">{error} <button onClick={reload} className="ml-2 underline">Retry</button></div>;
  if (!data) return <Loading label="Loading dashboard…" />;
  const k = data.kpis;
  const totalOrders = Object.values(data.byStatus).reduce((a, b) => a + b, 0);
  const dv = data.deliveryVsPickup;
  const dvTotal = dv.delivery.count + dv.pickup.count;
  const pct = (n) => (dvTotal ? Math.round((n / dvTotal) * 100) : 0);
  const hour = new Date().getHours();

  return (
    <>
      <PageTitle
        title={`Good ${hour < 12 ? 'morning' : hour < 18 ? 'afternoon' : 'evening'}, ${admin.first_name}`}
        text={new Date().toLocaleDateString('en-PH', { weekday: 'long', month: 'long', day: 'numeric', year: 'numeric' })}
        actions={<Link to="/admin/analytics" className="btn btn-secondary h-10 px-4 text-sm">Sales analytics <ArrowRight className="h-4 w-4" /></Link>}
      />
      <div className="grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-5">
        <StatCard label="Today's revenue" value={money(k.todayRevenue)} icon={CashIcon} tone="success" hint={`From ${k.receivedToday || 0} order${k.receivedToday === 1 ? '' : 's'} received & paid today, minus refunds`} hintOnHover />
        <StatCard label="Orders today" value={k.ordersToday} icon={OrdersIcon} hint={placedHint(k.placedToday, 'Placed today, not counting cancelled')} hintOnHover />
        <StatCard label="Customers" value={k.customers} icon={UsersIcon} tone="neutral" hint="Registered customer accounts" hintOnHover />
        <Link to="/admin/orders?section=delivered" className="contents"><StatCard label="Pending revenue" value={money(k.pendingRevenue || 0)} icon={ClockIcon} tone="warning" hint={`${k.pendingOrders || 0} order${k.pendingOrders === 1 ? '' : 's'} in progress – counted in revenue once completed & paid`} hintOnHover /></Link>
        <Link to="/admin/returns?status=open" className="contents"><StatCard label="Pending returns" value={k.pendingReturns} icon={ReturnIcon} tone={k.pendingReturns ? 'danger' : 'neutral'} hint="Open return / refund requests" hintOnHover /></Link>
      </div>

      <div className="mt-6 grid grid-cols-1 gap-6 xl:grid-cols-3">
        <Card title="Operations status" actions={<Link to="/admin/orders" className="text-sm font-medium text-primary-ink">Manage orders</Link>} className="flex flex-col xl:col-span-2" bodyClass="flex flex-1 flex-col p-5">
          <div className="mb-5 flex h-3 shrink-0 overflow-hidden rounded-full bg-subtle">
            {Object.entries(data.byStatus).map(([s, n]) => n > 0 && <span key={s} style={{ width: `${(n / totalOrders) * 100}%`, background: colorOf(s) }} title={`${STATUS_META[s]?.label || s}: ${n}`} />)}
          </div>
          <ul className="grid flex-1 auto-rows-fr grid-cols-2 gap-3 sm:grid-cols-3">
            {Object.entries(data.byStatus).map(([s, n]) => (
              <li key={s}>
                <Link to={`/admin/orders?section=${SECTION_OF[s] || ''}`} className="flex h-full items-center gap-3 rounded-xl border border-line p-3 hover:bg-raised">
                  <span className="h-10 w-1.5 rounded-full" style={{ background: colorOf(s) }} />
                  <span className="min-w-0">
                    <span className="block font-display text-2xl font-semibold">{n}</span>
                    <span className="block truncate text-xs text-muted">{STATUS_META[s].label}</span>
                  </span>
                  <span className="ml-auto text-xs text-faint">{totalOrders ? Math.round((n / totalOrders) * 100) : 0}%</span>
                </Link>
              </li>
            ))}
          </ul>
        </Card>

        <Card title="Delivery vs pick-up">
          <Chart type="pie" height={190} data={[{ label: 'Delivery', count: dv.delivery.count }, { label: 'Store pick-up', count: dv.pickup.count }]} series={[{ key: 'count', label: 'Orders' }]} format={(v) => Math.round(v)} />
          <div className="mt-4 grid grid-cols-2 gap-3 text-sm">
            <div className="rounded-xl bg-subtle p-3"><p className="flex items-center gap-1.5 text-xs text-muted"><TruckIcon className="h-4 w-4" /> Delivery</p><p className="font-display text-lg font-semibold">{pct(dv.delivery.count)}%</p><p className="text-xs text-faint">{money(dv.delivery.revenue)}</p></div>
            <div className="rounded-xl bg-subtle p-3"><p className="flex items-center gap-1.5 text-xs text-muted"><StoreIcon className="h-4 w-4" /> Pick-up</p><p className="font-display text-lg font-semibold">{pct(dv.pickup.count)}%</p><p className="text-xs text-faint">{money(dv.pickup.revenue)}</p></div>
          </div>
        </Card>
      </div>

      <div className="mt-6 grid grid-cols-1 gap-6 xl:grid-cols-3">
        <Card title="Recent orders" actions={<Link to="/admin/orders" className="text-sm font-medium text-primary-ink">View all</Link>} className="xl:col-span-2" bodyClass="">
          {data.recentOrders.length === 0 ? <p className="px-5 py-10 text-center text-sm text-muted">No orders yet.</p> : (
            <ul className="divide-y divide-line">
              {data.recentOrders.map((o) => (
                <li key={o.id}>
                  <Link to={`/admin/orders?search=${encodeURIComponent(o.order_number)}`} className="flex items-center gap-3 px-5 py-3 text-sm hover:bg-raised">
                    {o.delivery_method === 'pickup' ? <StoreIcon className="h-4 w-4 shrink-0 text-muted" /> : <TruckIcon className="h-4 w-4 shrink-0 text-muted" />}
                    <span className="w-24 shrink-0 font-mono font-semibold">{o.order_number}</span>
                    <span className="min-w-0 flex-1 truncate text-muted">{o.customer_name}</span>
                    <span className="hidden text-xs text-faint sm:block">{ago(o.created_at)}</span>
                    <span className="w-24 text-right font-medium">{money(o.total)}</span>
                    <Badge status={o.status}>{STATUS_META[o.status]?.label}</Badge>
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </Card>
        <Card title="Latest feedback" actions={<Link to="/admin/feedback" className="text-sm font-medium text-primary-ink">View all</Link>} bodyClass="">
          <div className="flex items-center gap-3 border-b border-line px-5 py-3">
            <span className="font-display text-2xl font-semibold">{data.feedbackSummary.average || '–'}</span>
            <div><Stars value={data.feedbackSummary.average} /><p className="text-xs text-muted">{data.feedbackSummary.count} ratings</p></div>
          </div>
          {data.latestFeedback.length === 0 ? <p className="px-5 py-8 text-center text-sm text-muted">No feedback yet.</p> : (
            <ul className="divide-y divide-line">
              {data.latestFeedback.map((f) => (
                <li key={f.id} className="px-5 py-3">
                  <div className="flex items-center justify-between gap-2"><span className="truncate text-sm font-medium">{f.name}</span><Stars value={f.rating} /></div>
                  <p className="text-[11px] text-faint">{f.subject} · {ago(f.created_at)}</p>
                  <p className="mt-1 line-clamp-2 text-sm text-muted">{f.comments}</p>
                </li>
              ))}
            </ul>
          )}
        </Card>
      </div>

      {data.lowStock.length > 0 && (
        <Card title="Low stock alerts" actions={<Link to="/admin/products?stock=low" className="text-sm font-medium text-primary-ink">Restock</Link>} className="mt-6" bodyClass="p-4">
          <ul className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-3">
            {data.lowStock.map((p) => (
              <li key={p.id} className="flex items-center gap-3 rounded-xl border border-line p-3">
                <span className="media-thumb h-11 w-11 shrink-0 p-1"><img src={imgSrc(p)} alt="" /></span>
                <span className="min-w-0 flex-1"><span className="block truncate text-sm font-medium">{p.name}</span><span className="text-xs text-muted">{p.category}</span></span>
                <Badge tone={p.stock === 0 ? 'danger' : 'warning'}>{p.stock === 0 ? 'Out' : `${p.stock} left`}</Badge>
              </li>
            ))}
          </ul>
        </Card>
      )}
    </>
  );
}
