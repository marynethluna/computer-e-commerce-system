import { useEffect, useMemo, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { OrdersAPI, SupportAPI } from '../../lib/api';
import { useLoad } from '../../lib/useLoad';
import { peso, imgSrc } from '../../lib/format';
import { Spinner, EmptyState } from '../../components/PageHeader';
import { StatusBadge, PaymentBadge } from '../../components/OrderTimeline';
import OrderActions from '../../components/OrderActions';
import ReturnsPanel from '../../components/ReturnsPanel';
import { PURCHASE_TABS, PAY_LABEL, OPEN_RETURN, REFUND_META, stepLabel, fmtDate, timeLeft } from '../../lib/orderStatus';
import { TabHeader, ErrorBox } from './AccountLayout';
import { OrdersIcon, SearchIcon, StoreIcon, TruckIcon, ClockIcon, CheckBadgeIcon, AlertIcon, BoxIcon } from '../../components/Icons';
import { orderEta } from '../../lib/orderEta';

const TAB_KEYS = PURCHASE_TABS.map(([k]) => k);
const EMPTY = {
  all: ['No orders yet', 'When you place an order, you can follow every step here.'],
  to_pay: ['Nothing to pay', 'Orders paid with GCash, Maya or bank transfer wait here until the payment is verified.'],
  to_ship: ['Nothing to ship', 'Paid and Cash on Delivery orders appear here while the seller confirms and packs them.'],
  to_receive: ['Nothing on the way', 'Shipped and delivered orders stay here until you confirm you received them.'],
  to_review: ['Nothing to rate', 'Orders you confirmed as received (and have not rated yet) appear here.'],
  cancelled: ['No cancelled orders', 'Orders cancelled by you, the seller, or automatically (unpaid after 24 hours) appear here.'],
};

/** Live "5h 12m left" for To Pay. */
function useNow(ms = 30000) {
  const [now, setNow] = useState(Date.now());
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), ms);
    return () => clearInterval(t);
  }, [ms]);
  return now;
}

/** One line under the items that explains where the order is, per tab (seller progress, courier, deadline…). */
function StatusLine({ o, now }) {
  const box = 'flex items-start gap-2 rounded-lg px-3 py-2 text-sm';
  const eta = orderEta(o, now);
  if (o.tab === 'to_pay')
    return o.payment_status === 'verifying' ? (
      <p className={`${box} bg-primary-soft text-primary-ink`}><ClockIcon className="mt-0.5 h-4 w-4 shrink-0" /> Payment submitted (ref {o.payment_reference}) – the seller is verifying it.</p>
    ) : (
      <p className={`${box} bg-accent-soft text-accent-ink`}>
        <ClockIcon className="mt-0.5 h-4 w-4 shrink-0" />
        <span>Pay {peso(o.total)} via {PAY_LABEL[o.payment_method]} by <b>{fmtDate(o.payment_deadline)}</b> · {timeLeft(o.payment_deadline, now)}{o.payment_note ? ` · Previous payment rejected: ${o.payment_note}` : ''}{eta ? <> · Pay now for <b>{eta.service.toLowerCase()}</b>: {eta.text}</> : null}</span>
      </p>
    );
  if (o.tab === 'to_ship') {
    if (o.cancel_request?.status === 'pending') return <p className={`${box} bg-warning/15 text-warning`}><AlertIcon className="mt-0.5 h-4 w-4 shrink-0" /> Cancellation requested – waiting for the seller’s decision.</p>;
    const p = o.preparation || {};
    const msg =
      o.status === 'pending'
        ? 'Waiting for the seller to confirm your order.'
        : o.status === 'preparing'
          ? `Seller is preparing your order${p.packed_at ? ' · items packed' : p.inventory_verified_at ? ' · stock checked, packing now' : ''}.`
          : 'Packed and ready – waiting for courier pick-up.';
    return (
      <div className="space-y-1.5">
        <p className={`${box} ${o.status === 'pending' ? 'bg-raised text-muted' : 'bg-accent-soft text-accent-ink'}`}><BoxIcon className="mt-0.5 h-4 w-4 shrink-0" /> <span>{msg}{eta ? <> · <b>{eta.service}: {eta.text}</b>{eta.late ? ' (running late – we’ll update you)' : ''}</> : null}</span></p>
        {o.cancel_request?.status === 'rejected' && <p className="px-1 text-xs text-muted">Cancellation declined: {o.cancel_request.response}</p>}
      </div>
    );
  }
  if (o.tab === 'to_receive' && o.status === 'delivered')
    return (
      <p className={`${box} bg-success-soft text-success`}>
        <CheckBadgeIcon className="mt-0.5 h-4 w-4 shrink-0" />
        <span>
          <b>{o.delivery_method === 'pickup' ? 'Picked up' : 'Delivered'} {fmtDate(o.delivered_at)}</b> – tap <b>Order received</b> once you have checked your items.
          {o.auto_confirm_at && <span className="block text-xs">If you don’t, the order is confirmed automatically on {fmtDate(o.auto_confirm_at)}. Return/refund requests open after confirmation ({o.return_window_days || 7} days).</span>}
        </span>
      </p>
    );
  if (o.tab === 'to_receive') {
    if (o.delivery_method === 'pickup') return <p className={`${box} bg-accent-soft text-accent-ink`}><StoreIcon className="mt-0.5 h-4 w-4 shrink-0" /> Ready for pick-up at our Trece Martires store (daily 9 AM – 8 PM). Bring your order number.</p>;
    const sh = o.shipment || {};
    const last = (o.tracking_events || []).at(-1);
    return (
      <p className={`${box} bg-primary-soft text-primary-ink`}>
        <TruckIcon className="mt-0.5 h-4 w-4 shrink-0" />
        <span>
          <b>{stepLabel(o.status)}</b> · {sh.courier} <span className="font-mono">{sh.tracking_number}</span>
          {sh.estimated_delivery ? ` · Est. delivery ${fmtDate(sh.estimated_delivery, false)}` : eta ? ` · Est. delivery ${eta.text}` : ''}
          {last?.location ? ` · ${last.location}` : ''}
        </span>
      </p>
    );
  }
  if (o.tab === 'to_review' || (o.status === 'completed' && o.return_deadline))
    return (
      <p className={`${box} bg-success-soft text-success`}>
        <CheckBadgeIcon className="mt-0.5 h-4 w-4 shrink-0" />
        <span>
          {o.received_by === 'store' ? 'Picked up & paid' : 'Received'} {fmtDate(o.received_at || o.completed_at, false)}{o.received_by === 'auto' ? ' (confirmed automatically)' : ''}
          {o.tab === 'to_review' ? ' – rate your items to help other builders.' : '.'}
          <ReturnDeadline o={o} now={now} />
        </span>
      </p>
    );
  if (o.status === 'cancelled')
    return (
      <p className={`${box} bg-danger-soft text-danger`}>
        <AlertIcon className="mt-0.5 h-4 w-4 shrink-0" />
        <span>Cancelled by {o.cancelled_by === 'seller' ? 'the seller' : o.cancelled_by === 'system' ? 'the system' : 'you'} · {o.cancellation_reason}{refundNote(o)}</span>
      </p>
    );
  return null;
}

/** "Return/refund until Dec 8, 5:00 PM · 3d left" – or "Return period ended …" (the button is hidden then). */
function ReturnDeadline({ o, now = Date.now(), block = true }) {
  const until = o.return_deadline || o.return_until;
  if (!until) return null;
  const open = new Date(until).getTime() > now;
  return (
    <span className={`${block ? 'block' : ''} text-xs ${open ? '' : 'text-muted'}`}>
      {open ? <>Return/refund requests until <b>{fmtDate(until)}</b> · {timeLeft(until, now)}</> : <>Return/refund period ended {fmtDate(until)}.</>}
    </span>
  );
}

/** Latest refund of a cancelled order, e.g. " · Refund approved ₱1,234". */
function refundNote(o) {
  const r = (o.refunds || []).filter((x) => x.source !== 'return').at(-1);
  return r ? ` · ${REFUND_META[r.status]?.label || r.status} ${peso(r.amount)}` : '';
}

function OrderCard({ o, onChange, onReturnCreated, now }) {
  const [more, setMore] = useState(false);
  const items = more ? o.items : o.items.slice(0, 2);
  return (
    <li className="card overflow-hidden">
      <div className="flex flex-wrap items-center gap-x-4 gap-y-1 border-b border-line bg-subtle px-5 py-3 text-sm">
        <span className="font-semibold">HEXORA TECH</span>
        <Link to={`/orders/${encodeURIComponent(o.order_number)}`} className="font-mono text-muted hover:text-accent-ink">{o.order_number}</Link>
        <span className="text-muted">{fmtDate(o.created_at, false)}</span>
        <span className="flex items-center gap-1.5 text-muted">{o.delivery_method === 'pickup' ? <StoreIcon className="h-4 w-4" /> : <TruckIcon className="h-4 w-4" />}{PAY_LABEL[o.payment_method]}</span>
        <span className="ml-auto flex flex-wrap items-center gap-2">
          <PaymentBadge order={o} />
          <StatusBadge status={o.status} method={o.delivery_method} />
        </span>
      </div>
      <ul className="divide-y divide-line-soft px-5">
        {items.map((it, idx) => (
          <li key={`${it.product_id}:${idx}`} className="flex items-center gap-4 py-3">
            <span className="media-thumb h-16 w-16 p-1"><img src={imgSrc(it)} alt="" /></span>
            <div className="min-w-0 flex-1">
              <Link to={`/product/${it.product_id}`} className="line-clamp-1 text-sm font-medium hover:text-accent-ink">{it.product_name}</Link>
              <p className="text-xs text-muted">x{it.quantity}</p>
              {(o.reviewed_product_ids || []).includes(it.product_id) && <p className="mt-0.5 inline-flex items-center gap-1 text-xs font-medium text-success"><CheckBadgeIcon className="h-3.5 w-3.5" /> Rated</p>}
            </div>
            <p className="text-sm font-medium">{peso(it.price)}</p>
          </li>
        ))}
        {o.items.length > 2 && (
          <li className="py-2 text-center">
            <button type="button" onClick={() => setMore((m) => !m)} className="text-xs font-medium text-muted hover:text-fg">{more ? 'Show less' : `View ${o.items.length - 2} more item(s)`}</button>
          </li>
        )}
      </ul>
      <div className="space-y-3 border-t border-line px-5 py-4">
        <div className="flex flex-wrap items-baseline justify-end gap-2 text-sm">
          <span className="text-muted">Order total ({o.items.reduce((n, i) => n + i.quantity, 0)} item{o.items.reduce((n, i) => n + i.quantity, 0) === 1 ? '' : 's'}):</span>
          <span className="font-display text-xl font-semibold text-accent-ink">{peso(o.total)}</span>
        </div>
        <StatusLine o={o} now={now} />
        <OrderActions order={o} onChange={onChange} onReturnCreated={onReturnCreated} />
      </div>
    </li>
  );
}

/** Dashboard → My Purchases (marketplace tabs: All / To Pay / To Ship / To Receive / To Review / Cancelled / Returns). */
export default function OrdersTab() {
  const [params, setParams] = useSearchParams();
  const legacy = { active: 'to_ship', preparing: 'to_ship', ready: 'to_receive', delivered: 'to_review', completed: 'all', cancelled: 'cancelled' }[params.get('status')];
  const tab = TAB_KEYS.includes(params.get('tab')) ? params.get('tab') : legacy || 'all';
  const [q, setQ] = useState('');
  const now = useNow();
  const { data: orders, setData, error, reload } = useLoad(() => OrdersAPI.list(), [], { live: ['orders', 'payments', 'refunds', 'return_requests', 'reviews'] });
  const { data: returns, reload: reloadReturns } = useLoad(() => SupportAPI.returns(), [], { live: ['return_requests', 'refunds', 'orders'] });

  const replace = (o) => o && setData((list) => list.map((x) => (x.order_number === o.order_number ? o : x)));
  const onReturnCreated = () => {
    reload();
    reloadReturns();
  };

  const counts = useMemo(() => {
    const c = { all: orders?.length || 0, to_pay: 0, to_ship: 0, to_receive: 0, to_review: 0 };
    (orders || []).forEach((o) => { if (o.tab in c) c[o.tab] += 1; });
    c.returns = (returns || []).filter((r) => OPEN_RETURN.includes(r.status)).length;
    return c;
  }, [orders, returns]);

  const shown = useMemo(() => {
    const term = q.trim().toLowerCase();
    return (orders || []).filter(
      (o) => (tab === 'all' || o.tab === tab) && (!term || o.order_number.toLowerCase().includes(term) || o.items.some((i) => i.product_name.toLowerCase().includes(term)) || (o.shipment?.tracking_number || '').toLowerCase().includes(term))
    );
  }, [orders, tab, q]);
  const shownReturns = useMemo(() => {
    const term = q.trim().toLowerCase();
    return (returns || []).filter((r) => !term || [r.request_number, r.order_number, r.product_name].some((v) => String(v).toLowerCase().includes(term)));
  }, [returns, q]);

  const setTab = (t) => {
    const next = new URLSearchParams();
    if (t !== 'all') next.set('tab', t);
    setParams(next, { replace: true });
  };

  if (error && !orders) return <ErrorBox message={error} onRetry={reload} />;
  if (!orders) return <Spinner label="Loading your purchases…" />;

  return (
    <>
      <TabHeader title="My Purchases" text="Pay, track, confirm, rate and return your orders – every step in one place." />
      <div className="card mb-5 overflow-hidden">
        <div className="scrollbar-none flex overflow-x-auto border-b border-line" role="tablist" aria-label="Purchase status">
          {PURCHASE_TABS.map(([k, label]) => (
            <button
              key={k}
              type="button"
              role="tab"
              aria-selected={tab === k}
              onClick={() => setTab(k)}
              className={`relative flex min-w-[96px] flex-1 shrink-0 items-center justify-center gap-1.5 whitespace-nowrap px-3 py-3.5 text-sm font-medium transition-colors ${tab === k ? 'text-accent-ink' : 'text-muted hover:text-fg'}`}
            >
              {label}
              {k !== 'all' && k !== 'cancelled' && counts[k] > 0 && <span className={`min-w-[20px] rounded-full px-1.5 text-[11px] font-semibold ${tab === k ? 'bg-accent text-on-accent' : 'bg-raised text-muted'}`}>{counts[k]}</span>}
              <span aria-hidden="true" className={`absolute inset-x-3 bottom-0 h-0.5 rounded-full transition-colors ${tab === k ? 'bg-accent' : 'bg-transparent'}`} />
            </button>
          ))}
        </div>
        <label className="relative block p-3">
          <span className="sr-only">Search purchases</span>
          <SearchIcon className="pointer-events-none absolute left-6 top-1/2 h-4 w-4 -translate-y-1/2 text-faint" />
          <input className="field h-10 pl-9 text-sm" placeholder={tab === 'returns' ? 'Search by request no., order no. or product' : 'Search by order no., product or tracking no.'} value={q} onChange={(e) => setQ(e.target.value)} />
        </label>
      </div>

      {tab === 'returns' ? (
        returns ? <ReturnsPanel list={shownReturns} reload={onReturnCreated} /> : <Spinner label="Loading returns…" />
      ) : orders.length === 0 ? (
        <EmptyState icon={OrdersIcon} title={EMPTY.all[0]} text={EMPTY.all[1]} action={{ to: '/products', label: 'Start shopping' }} />
      ) : shown.length === 0 ? (
        <div className="card flex flex-col items-center px-6 py-14 text-center">
          <span className="flex h-12 w-12 items-center justify-center rounded-full bg-accent-soft text-accent-ink"><OrdersIcon className="h-6 w-6" /></span>
          <p className="mt-4 font-semibold">{q ? 'No matching orders' : EMPTY[tab][0]}</p>
          <p className="mt-1 max-w-sm text-sm text-muted">{q ? `Nothing in this tab matches “${q}”.` : EMPTY[tab][1]}</p>
        </div>
      ) : (
        <ul className="space-y-4">
          {shown.map((o) => <OrderCard key={o.order_number} o={o} onChange={replace} onReturnCreated={onReturnCreated} now={now} />)}
        </ul>
      )}
    </>
  );
}
