import { useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { api, OrdersAPI } from '../lib/api';
import { useConfirm } from '../context/ConfirmContext';
import { useToast } from '../context/ToastContext';
import { peso, imgSrc } from '../lib/format';
import { Spinner, Breadcrumb, EmptyState } from '../components/PageHeader';
import { OrdersIcon, ChevronRight, CheckIcon, StoreIcon, TruckIcon, CreditCardIcon, BoxIcon, StarIcon, CheckBadgeIcon } from '../components/Icons';

const PAY = { cod: 'Cash on Delivery', gcash: 'GCash', maya: 'Maya', bank_transfer: 'Bank Transfer' };
const date = (d) => new Date(d).toLocaleString('en-US', { dateStyle: 'medium', timeStyle: 'short' });

function useAuthed(url) {
  const navigate = useNavigate();
  const [data, setData] = useState(undefined);
  useEffect(() => {
    api.get(url).then(setData).catch((e) => {
      if (e.status === 401) navigate('/login', { replace: true, state: { flash: { type: 'error', message: 'Please log in first.' } } });
      else setData(null);
    });
  }, [url, navigate]);
  return [data, setData];
}

const isOpen = (status) => !['completed', 'cancelled'].includes(String(status).toLowerCase());

/** JanShop receive_order.php → POST /api/orders/:orderNumber/receive (status → completed, unlocks reviews). */
function useReceive(onDone) {
  const confirm = useConfirm();
  const { showToast } = useToast();
  const [busy, setBusy] = useState(null);
  const receive = async (orderNumber) => {
    const ok = await confirm({
      title: 'Confirm order received?',
      message: 'Only confirm once you have the items in hand. You will then be able to review them.',
      confirmText: 'Yes, I received it',
    });
    if (!ok) return;
    setBusy(orderNumber);
    try {
      const d = await OrdersAPI.receive(orderNumber);
      onDone(d.order);
      showToast(d.message, true, 'Order completed');
    } catch (e) {
      showToast(e.message, false);
    } finally {
      setBusy(null);
    }
  };
  return { receive, busy };
}

const STATUS_TONE = {
  active: 'bg-primary-soft text-primary-ink',
  pending: 'bg-primary-soft text-primary-ink',
  processing: 'bg-primary-soft text-primary-ink',
  completed: 'bg-success-soft text-success',
  delivered: 'bg-success-soft text-success',
  cancelled: 'bg-danger-soft text-danger',
};
const StatusBadge = ({ status }) => (
  <span className={`rounded-full px-2.5 py-0.5 text-xs font-medium capitalize ${STATUS_TONE[status] || 'bg-raised text-muted'}`}>{status}</span>
);

/** Customer "My Orders" (login required). */
export default function Orders() {
  const [orders, setOrders] = useAuthed('/orders');
  const { receive, busy } = useReceive((updated) => setOrders((list) => list.map((o) => (o.order_number === updated.order_number ? updated : o))));
  if (orders === undefined) return <Spinner label="Loading your orders…" />;
  return (
    <div className="container-page max-w-5xl py-8">
      <Breadcrumb items={[{ to: '/', label: 'Home' }, { label: 'My orders' }]} />
      <h1 className="mb-8 text-3xl font-semibold sm:text-4xl">My orders</h1>
      {!orders?.length ? (
        <EmptyState icon={OrdersIcon} title="No orders yet" text="When you place an order, it will appear here with its status and receipt." action={{ to: '/products', label: 'Start shopping' }} />
      ) : (
        <ul className="card divide-y divide-line overflow-hidden">
          {orders.map((o) => (
            <li key={o.id} className="flex flex-col sm:flex-row sm:items-center">
              <Link to={`/orders/${o.order_number}`} className="flex flex-1 flex-wrap items-center justify-between gap-3 px-5 py-4 transition-colors hover:bg-subtle">
                <div>
                  <p className="font-mono text-sm font-semibold text-fg">{o.order_number}</p>
                  <p className="mt-0.5 text-xs text-muted">{date(o.created_at)} · {o.items.length} item{o.items.length > 1 ? 's' : ''} · {PAY[o.payment_method]}</p>
                </div>
                <div className="flex items-center gap-4">
                  <StatusBadge status={o.status} />
                  <span className="font-display font-semibold">{peso(o.total)}</span>
                  <ChevronRight className="h-4 w-4 text-faint" />
                </div>
              </Link>
              {isOpen(o.status) && (
                <div className="px-5 pb-4 sm:py-4 sm:pl-0">
                  <button type="button" onClick={() => receive(o.order_number)} disabled={busy === o.order_number} className="btn btn-secondary h-9 w-full px-4 text-[13px] sm:w-auto">
                    <BoxIcon className="h-4 w-4" /> {busy === o.order_number ? 'Updating…' : 'Order received'}
                  </button>
                </div>
              )}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

export function OrderDetail() {
  const { orderNumber } = useParams();
  const [o, setOrder] = useAuthed(`/orders/${encodeURIComponent(orderNumber)}`);
  const { receive, busy } = useReceive(setOrder);
  if (o === undefined) return <Spinner label="Loading order…" />;
  if (o === null)
    return (
      <div className="container-page max-w-5xl py-12">
        <EmptyState icon={OrdersIcon} title="Order not found" text="We couldn't find that order on your account." action={{ to: '/orders', label: 'Back to my orders' }} />
      </div>
    );
  return (
    <div className="container-page max-w-5xl py-8">
      <Breadcrumb items={[{ to: '/orders', label: 'My orders' }, { label: o.order_number }]} />
      <div className="mb-8 flex flex-col items-center rounded-2xl border border-line bg-subtle px-6 py-10 text-center">
        <span className="flex h-14 w-14 items-center justify-center rounded-full bg-success-soft text-success"><CheckIcon className="h-7 w-7" /></span>
        <h1 className="mt-4 text-2xl font-semibold sm:text-3xl">Thank you for your order</h1>
        <p className="mt-2 text-sm text-muted">Order <span className="font-mono font-semibold text-fg">{o.order_number}</span> · placed {date(o.created_at)}</p>
        <div className="mt-3"><StatusBadge status={o.status} /></div>
        {isOpen(o.status) ? (
          <div className="mt-5 flex flex-col items-center gap-2">
            <button type="button" onClick={() => receive(o.order_number)} disabled={busy === o.order_number} className="btn btn-primary h-10 px-5 text-sm">
              <BoxIcon className="h-4 w-4" /> {busy === o.order_number ? 'Updating…' : 'Order received'}
            </button>
            <p className="text-xs text-muted">Got your items? Confirm to complete the order and leave reviews.</p>
          </div>
        ) : String(o.status).toLowerCase() === 'completed' && (
          <p className="mt-4 text-sm text-muted">Order completed. Share your thoughts on the items below.</p>
        )}
      </div>
      <div className="grid grid-cols-1 gap-6 md:grid-cols-3">
        <div className="card p-6 md:col-span-2">
          <h2 className="mb-2 text-lg font-semibold">Items</h2>
          <ul className="divide-y divide-line">
            {o.items.map((it) => (
              <li key={it.product_id} className="flex items-center gap-4 py-4">
                <span className="media-thumb h-16 w-16 p-1"><img src={imgSrc(it)} alt="" /></span>
                <div className="min-w-0 flex-1">
                  <Link to={`/product/${it.product_id}`} className="text-sm font-medium hover:text-primary-ink">{it.product_name}</Link>
                  <p className="text-xs text-muted">{it.quantity} × {peso(it.price)}</p>
                  {String(o.status).toLowerCase() === 'completed' && (
                    (o.reviewed_product_ids || []).includes(it.product_id) ? (
                      <p className="mt-1.5 inline-flex items-center gap-1 text-xs font-medium text-success"><CheckBadgeIcon className="h-3.5 w-3.5" /> Reviewed</p>
                    ) : (
                      <Link to={`/product/${it.product_id}#reviews`} className="mt-1.5 inline-flex items-center gap-1 text-xs font-medium text-primary-ink hover:text-primary-hover"><StarIcon className="h-3.5 w-3.5" /> Write a review</Link>
                    )
                  )}
                </div>
                <p className="font-semibold">{peso(it.price * it.quantity)}</p>
              </li>
            ))}
          </ul>
        </div>
        <div className="card h-fit space-y-3 p-6 text-sm">
          <h2 className="mb-1 text-lg font-semibold">Summary</h2>
          <div className="flex justify-between"><span className="text-muted">Subtotal</span><span className="font-medium">{peso(o.subtotal)}</span></div>
          <div className="flex justify-between"><span className="text-muted">Delivery</span><span className={`font-medium ${o.delivery_fee === 0 ? 'text-success' : ''}`}>{o.delivery_fee === 0 ? 'Free' : peso(o.delivery_fee)}</span></div>
          {o.discount > 0 && <div className="flex justify-between"><span className="text-muted">Discount ({o.promo_code})</span><span className="font-medium text-success">−{peso(o.discount)}</span></div>}
          <div className="flex items-baseline justify-between border-t border-line pt-3"><span className="font-medium">Total</span><span className="font-display text-xl font-semibold">{peso(o.total)}</span></div>
          <div className="space-y-2 border-t border-line pt-3 text-xs text-muted">
            <p className="flex gap-2">{o.delivery_method === 'pickup' ? <><StoreIcon className="h-4 w-4 shrink-0" /> Store pick-up</> : <><TruckIcon className="h-4 w-4 shrink-0" /> {[o.delivery_address, o.delivery_city, o.delivery_province].filter(Boolean).join(', ')}</>}</p>
            <p className="flex gap-2"><CreditCardIcon className="h-4 w-4 shrink-0" /> {PAY[o.payment_method]}</p>
          </div>
        </div>
      </div>
    </div>
  );
}
