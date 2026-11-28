import { useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { api } from '../lib/api';
import { peso, imgSrc } from '../lib/format';
import { Spinner, Breadcrumb } from '../components/PageHeader';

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
  return data;
}

/** Customer "My Orders" (Project A customer-protected orders page). */
export default function Orders() {
  const orders = useAuthed('/orders');
  if (orders === undefined) return <Spinner />;
  return (
    <div className="mx-auto max-w-5xl px-6 py-8">
      <h1 className="mb-6 text-2xl font-black">My Orders</h1>
      {!orders?.length ? (
        <div className="rounded-xl border border-line-soft bg-white p-10 text-center">
          <p className="mb-3 text-4xl">📦</p>
          <p className="font-bold">No orders yet</p>
          <Link to="/products" className="mt-4 inline-block rounded-xl bg-brand px-5 py-2 text-sm font-bold text-white">Start Shopping</Link>
        </div>
      ) : (
        <div className="space-y-3">
          {orders.map((o) => (
            <Link key={o.id} to={`/orders/${o.order_number}`} className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-line-soft bg-white p-4 transition-shadow hover:shadow-md">
              <div>
                <p className="font-black">{o.order_number}</p>
                <p className="text-xs text-muted">{date(o.created_at)} · {o.items.length} item{o.items.length > 1 ? 's' : ''} · {PAY[o.payment_method]}</p>
              </div>
              <div className="flex items-center gap-3">
                <span className="rounded-full bg-mint px-2.5 py-0.5 text-[11px] font-bold capitalize text-brand">{o.status}</span>
                <span className="font-black text-brand">{peso(o.total)}</span>
              </div>
            </Link>
          ))}
        </div>
      )}
    </div>
  );
}

export function OrderDetail() {
  const { orderNumber } = useParams();
  const o = useAuthed(`/orders/${encodeURIComponent(orderNumber)}`);
  if (o === undefined) return <Spinner />;
  if (o === null) return <div className="mx-auto max-w-5xl px-6 py-16 text-center font-bold">Order not found.</div>;
  return (
    <div className="mx-auto max-w-5xl px-6 py-8">
      <Breadcrumb items={[{ to: '/orders', label: 'My Orders' }, { label: o.order_number }]} />
      <div className="mb-6 rounded-2xl border border-mint-border bg-mint p-6 text-center">
        <p className="text-4xl">🎉</p>
        <h1 className="mt-2 text-2xl font-black">Thank you for your order!</h1>
        <p className="mt-1 text-sm text-muted">Order <b className="text-brand">{o.order_number}</b> · placed {date(o.created_at)}</p>
      </div>
      <div className="grid gap-6 md:grid-cols-3">
        <div className="rounded-xl border border-line-soft bg-white p-5 md:col-span-2">
          <h2 className="mb-3 font-black">Items</h2>
          <ul className="divide-y divide-line-soft">
            {o.items.map((it) => (
              <li key={it.product_id} className="flex items-center gap-3 py-3">
                <img src={imgSrc(it)} alt="" className="h-14 w-14 rounded-lg border border-line-soft object-contain p-0.5" />
                <div className="flex-1"><p className="text-sm font-bold">{it.product_name}</p><p className="text-xs text-muted">{it.quantity} × {peso(it.price)}</p></div>
                <p className="font-black">{peso(it.price * it.quantity)}</p>
              </li>
            ))}
          </ul>
        </div>
        <div className="h-fit space-y-2 rounded-xl border border-line-soft bg-white p-5 text-sm">
          <h2 className="mb-2 font-black">Summary</h2>
          <div className="flex justify-between"><span className="text-muted">Subtotal</span><b>{peso(o.subtotal)}</b></div>
          <div className="flex justify-between"><span className="text-muted">Delivery</span><b className={o.delivery_fee === 0 ? 'text-green-600' : ''}>{o.delivery_fee === 0 ? 'FREE' : peso(o.delivery_fee)}</b></div>
          {o.discount > 0 && <div className="flex justify-between"><span className="text-muted">Discount ({o.promo_code})</span><b className="text-red-500">-{peso(o.discount)}</b></div>}
          <div className="flex justify-between border-t border-line pt-2 text-base font-black"><span>Total</span><span className="text-brand">{peso(o.total)}</span></div>
          <p className="pt-2 text-xs text-muted">{o.delivery_method === 'pickup' ? '🏬 Store pick-up' : `🚚 ${[o.delivery_address, o.delivery_city, o.delivery_province].filter(Boolean).join(', ')}`}</p>
          <p className="text-xs text-muted">💳 {PAY[o.payment_method]}</p>
        </div>
      </div>
    </div>
  );
}
