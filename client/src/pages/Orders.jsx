import { useEffect, useState } from 'react';
import { Link, Navigate, useLocation, useNavigate, useParams } from 'react-router-dom';
import OrderTimeline, { TrackingTimeline, StatusBadge, PaymentBadge, ReturnBadge, ActivityLog } from '../components/OrderTimeline';
import OrderActions from '../components/OrderActions';
import { OrdersAPI } from '../lib/api';
import { peso, imgSrc } from '../lib/format';
import { Spinner, Breadcrumb, EmptyState } from '../components/PageHeader';
import { STATUS_META, PAY_LABEL, TAB_LABEL, stepLabel, fmtDate, timeLeft } from '../lib/orderStatus';
import { PaymentRecords, RefundRecords } from '../components/MoneyRecords';
import { OrdersIcon, StoreIcon, TruckIcon, CreditCardIcon, ClockIcon, TagIcon, CheckBadgeIcon, PinIcon, AlertIcon } from '../components/Icons';

/** Old /orders URL → My Purchases. */
export default function Orders() {
  return <Navigate to="/account/orders" replace />;
}

function useOrder(orderNumber) {
  const navigate = useNavigate();
  const [data, setData] = useState(undefined);
  useEffect(() => {
    OrdersAPI.show(orderNumber).then(setData).catch((e) => {
      if (e.status === 401) navigate('/login', { replace: true, state: { flash: { type: 'error', message: 'Please log in first.' } } });
      else setData(null);
    });
  }, [orderNumber, navigate]);
  return [data, setData];
}

/** Headline + explanation for the current state (customer wording). */
function headline(o) {
  if (o.status === 'cancelled') {
    const open = (o.refunds || []).find((r) => !['completed', 'rejected'].includes(r.status));
    return ['Order cancelled', `${o.cancellation_reason}${open ? ` · Refund ${open.refund_number} is ${open.status.replace('_', ' ')}.` : ''}`];
  }
  if (o.tab === 'to_pay') {
    if (o.payment_status === 'verifying') return ['Verifying your payment', 'We received your payment reference and are confirming it against our ' + PAY_LABEL[o.payment_method] + ' account.'];
    if (o.payment_status === 'failed') return ['Payment could not be verified', `${o.payment_note || 'Please check the reference.'} Pay again before ${fmtDate(o.payment_deadline)} (${timeLeft(o.payment_deadline)}) – your items stay reserved until then.`];
    return ['Waiting for payment', `Pay ${peso(o.total)} before ${fmtDate(o.payment_deadline)} (${timeLeft(o.payment_deadline)}). Your items are reserved until then; after that the order is cancelled automatically.`];
  }
  if (o.cancel_request?.status === 'pending') return ['Cancellation requested', 'The seller will approve or decline your request shortly.'];
  if (o.status === 'pending') return ['Waiting for seller confirmation', o.payment_method === 'cod' ? 'Cash on Delivery – you pay when the order arrives.' : 'Payment received. The seller will confirm your order shortly.'];
  if (o.status === 'preparing') return ['The seller is preparing your order', o.preparation?.packed_at ? 'Your items are packed.' : o.preparation?.inventory_verified_at ? 'Stock checked – packing your items now.' : 'Order accepted. Checking stock and packing.'];
  return [stepLabel(o.status, o.delivery_method), STATUS_META[o.status]?.desc];
}

export function OrderDetail() {
  const { orderNumber } = useParams();
  const [o, setOrder] = useOrder(orderNumber);
  const { state } = useLocation();
  if (o === undefined) return <Spinner label="Loading order…" />;
  if (o === null)
    return (
      <div className="container-page py-8">
        <EmptyState icon={OrdersIcon} title="Order not found" text="We couldn't find that order on your account." action={{ to: '/account/orders', label: 'Back to My Purchases' }} />
      </div>
    );
  const [title, text] = headline(o);
  const showTracking = o.delivery_method !== 'pickup' && (['shipped', 'in_transit', 'out_for_delivery', 'delivered', 'completed'].includes(o.status) || o.shipment?.tracking_number);
  return (
    <div className="container-page py-8">
      <Breadcrumb items={[{ to: '/account/orders', label: 'My Purchases' }, { label: o.order_number }]} />

      {state?.justPlaced && (
        <div className="mb-5 flex items-start gap-3 rounded-2xl border border-success/30 bg-success-soft p-4 text-sm">
          <CheckBadgeIcon className="mt-0.5 h-5 w-5 shrink-0 text-success" />
          <p><span className="font-semibold text-success">Thank you for your order!</span> <span className="text-fg">{o.tab === 'to_pay' ? 'Complete your payment below so the seller can confirm it.' : 'The seller will confirm it shortly – we’ll notify you at every step.'}</span></p>
        </div>
      )}

      <section className="card mb-6 overflow-hidden" aria-labelledby="ord-h">
        <div className={`flex flex-col gap-4 p-5 sm:flex-row sm:items-center sm:p-6 ${o.status === 'cancelled' ? 'bg-danger-soft' : 'bg-accent-soft'}`}>
          <div className="min-w-0 flex-1">
            <p className={`text-xs font-semibold uppercase tracking-wider ${o.status === 'cancelled' ? 'text-danger' : 'text-accent-ink'}`}>{TAB_LABEL[o.tab] || 'Order'}</p>
            <h1 id="ord-h" className="mt-1 text-xl font-semibold sm:text-2xl">{title}</h1>
            {text && <p className="mt-1 text-sm text-muted">{text}</p>}
          </div>
          <div className="flex flex-wrap gap-2 sm:flex-col sm:items-end">
            <StatusBadge status={o.status} method={o.delivery_method} />
            <PaymentBadge order={o} />
          </div>
        </div>
        <div className="border-t border-line p-5 sm:p-6">
          <OrderTimeline order={o} />
        </div>
        <div className="border-t border-line px-5 py-4 sm:px-6">
          <OrderActions order={o} onChange={setOrder} details={false} />
        </div>
      </section>

      {o.cancel_request?.status === 'rejected' && (
        <p className="mb-6 flex items-start gap-2 rounded-xl border border-line bg-raised p-4 text-sm"><AlertIcon className="mt-0.5 h-4 w-4 shrink-0 text-warning" /> Your cancellation request was declined: {o.cancel_request.response}</p>
      )}

      {showTracking && (
        <section id="tracking" className="card mb-6 p-5 sm:p-6" aria-labelledby="track-h">
          <h2 id="track-h" className="mb-4 text-lg font-semibold">Shipping & tracking</h2>
          <TrackingTimeline order={o} />
        </section>
      )}

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
        <div className="space-y-6 lg:col-span-2">
          <section className="card p-5 sm:p-6">
            <h2 className="mb-2 text-lg font-semibold">Items</h2>
            <ul className="divide-y divide-line">
              {o.items.map((it) => {
                const ret = (o.returns || []).find((r) => r.product_id === it.product_id && (r.sku || '') === (it.sku || ''));
                return (
                  <li key={`${it.product_id}:${it.sku || ''}`} className="flex items-center gap-4 py-4">
                    <span className="media-thumb h-16 w-16 p-1"><img src={imgSrc(it)} alt="" /></span>
                    <div className="min-w-0 flex-1">
                      <Link to={`/product/${it.product_id}`} className="text-sm font-medium hover:text-accent-ink">{it.product_name}</Link>
                      {it.attributes?.length > 0 ? (
                        <p className="text-xs text-fg">{it.attributes.map((a) => <span key={a.name} className="mr-2"><span className="text-muted">{a.name}:</span> {a.value}</span>)}</p>
                      ) : it.variation ? <p className="text-xs text-fg"><span className="text-muted">Option:</span> {it.variation}</p> : null}
                      <p className="text-xs text-muted">{it.quantity} × {peso(it.price)}{it.sku ? <span className="ml-1.5 font-mono text-faint">SKU {it.sku}</span> : null}</p>
                      <div className="mt-1 flex flex-wrap gap-2">
                        {(o.reviewed_product_ids || []).includes(it.product_id) && <span className="inline-flex items-center gap-1 text-xs font-medium text-success"><CheckBadgeIcon className="h-3.5 w-3.5" /> Rated</span>}
                        {ret && <Link to="/account/orders?tab=returns" className="inline-flex items-center gap-1 text-xs">{ret.request_number} <ReturnBadge status={ret.status} /></Link>}
                      </div>
                    </div>
                    <p className="font-semibold">{peso(it.line_total ?? it.price * it.quantity)}</p>
                  </li>
                );
              })}
            </ul>
          </section>
          <section className="card p-5 sm:p-6">
            <h2 className="mb-2 text-lg font-semibold">Order history</h2>
            <ActivityLog order={o} />
          </section>
        </div>

        <aside className="space-y-6">
          <section className="card space-y-3 p-5 text-sm sm:p-6">
            <h2 className="mb-1 text-lg font-semibold">Payment</h2>
            <div className="flex justify-between"><span className="text-muted">Subtotal</span><span className="font-medium">{peso(o.subtotal)}</span></div>
            <div className="flex justify-between"><span className="text-muted">Shipping</span><span className={`font-medium ${o.delivery_fee === 0 ? 'text-success' : ''}`}>{o.delivery_fee === 0 ? 'Free' : peso(o.delivery_fee)}</span></div>
            {o.discount > 0 && <div className="flex justify-between"><span className="text-muted">Voucher ({o.promo_code})</span><span className="font-medium text-success">−{peso(o.discount)}</span></div>}
            <div className="flex items-baseline justify-between border-t border-line pt-3"><span className="font-medium">Order total</span><span className="font-display text-xl font-semibold text-accent-ink">{peso(o.total)}</span></div>
            <dl className="space-y-1.5 border-t border-line pt-3 text-xs">
              <div className="flex justify-between gap-3"><dt className="text-muted">Method</dt><dd className="flex items-center gap-1.5 font-medium"><CreditCardIcon className="h-3.5 w-3.5" />{PAY_LABEL[o.payment_method]}</dd></div>
              <div className="flex justify-between gap-3"><dt className="text-muted">Status</dt><dd><PaymentBadge order={o} /></dd></div>
              {o.tab === 'to_pay' && o.payment_deadline && <div className="flex justify-between gap-3"><dt className="text-muted">Pay by</dt><dd className="font-medium text-accent-ink">{fmtDate(o.payment_deadline)}</dd></div>}
            </dl>
            {o.payments?.length > 0 && (
              <div className="border-t border-line pt-3">
                <h3 className="mb-2 text-xs font-semibold uppercase tracking-wider text-faint">Payment records</h3>
                <PaymentRecords payments={o.payments} />
              </div>
            )}
            {o.refunds?.length > 0 && (
              <div className="border-t border-line pt-3">
                <h3 className="mb-2 text-xs font-semibold uppercase tracking-wider text-faint">Refunds</h3>
                <RefundRecords refunds={o.refunds} />
              </div>
            )}
          </section>
          <section className="card space-y-2 p-5 text-sm sm:p-6">
            <h2 className="mb-1 text-lg font-semibold">{o.delivery_method === 'pickup' ? 'Store pick-up' : 'Delivery address'}</h2>
            <p className="font-medium">{o.customer_name} · {o.customer_phone}</p>
            {o.delivery_method === 'pickup' ? (
              <p className="flex gap-2 text-muted"><StoreIcon className="mt-0.5 h-4 w-4 shrink-0" /> HEXORA TECH, Paragon Village, Brgy. Cabuco, Trece Martires City, Cavite · daily 9 AM – 8 PM</p>
            ) : (
              <p className="flex gap-2 text-muted"><PinIcon className="mt-0.5 h-4 w-4 shrink-0" /> {[o.delivery_address, o.delivery_city, o.delivery_province, o.delivery_zip].filter(Boolean).join(', ')}</p>
            )}
            {o.preferred_delivery_time && o.delivery_method !== 'pickup' && <p className="flex gap-2 text-xs text-muted"><ClockIcon className="h-4 w-4 shrink-0" /> Preferred time: {o.preferred_delivery_time}</p>}
            {o.delivery_notes && <p className="flex gap-2 text-xs text-muted"><TruckIcon className="h-4 w-4 shrink-0" /> {o.delivery_notes}</p>}
            {o.gift_note && <p className="flex gap-2 text-xs text-muted"><TagIcon className="h-4 w-4 shrink-0" /> Gift note: “{o.gift_note}”</p>}
            <p className="border-t border-line pt-2 text-xs text-muted">Order <span className="font-mono">{o.order_number}</span> · placed {fmtDate(o.created_at)}</p>
          </section>
          <Link to="/account/orders" className="btn btn-secondary h-11 w-full text-sm">Back to My Purchases</Link>
        </aside>
      </div>
    </div>
  );
}
