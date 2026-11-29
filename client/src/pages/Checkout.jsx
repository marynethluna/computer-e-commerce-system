import { useEffect, useMemo, useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { api } from '../lib/api';
import { useSession } from '../context/SessionContext';
import { peso, imgSrc } from '../lib/format';
import { Spinner, Breadcrumb } from '../components/PageHeader';
import { TruckIcon, StoreIcon, CashIcon, AlertIcon } from '../components/Icons';

const PAYMENTS = [
  { id: 'cod', label: 'Cash on Delivery', logo: null, hint: 'Pay when your order arrives' },
  { id: 'gcash', label: 'GCash', logo: '/images/products/gcash.png', hint: '11-digit GCash number' },
  { id: 'maya', label: 'Maya', logo: '/images/products/maya.png', hint: '11-digit Maya number' },
  { id: 'bank_transfer', label: 'Bank Transfer', logo: '/images/products/BDO.png', hint: 'Bank account number' },
];

const field = 'field';

/** Checkout (GET/POST /api/checkout, login required): delivery method, address, payment, order summary. */
export default function Checkout() {
  const { search } = useLocation();
  const navigate = useNavigate();
  const { refresh } = useSession();
  const [data, setData] = useState(null);
  const [form, setForm] = useState({ delivery_method: 'delivery', payment_method: 'cod', payment_reference: '', address: '', city: '', province: '', zip: '', delivery_notes: '', preferred_time: '' });
  const [error, setError] = useState(null);
  const [placing, setPlacing] = useState(false);

  useEffect(() => {
    api
      .get(`/checkout${search}`)
      .then((d) => {
        setData(d);
        setForm((f) => ({ ...f, address: d.defaultAddress, city: d.defaultCity, province: d.defaultProvince, zip: d.defaultZip }));
      })
      .catch((e) => {
        if (e.status === 401) navigate('/login?redirect=cart', { replace: true, state: { flash: { type: 'error', message: 'Please log in to checkout.' } } });
        else navigate(e.data?.redirect || '/cart', { replace: true, state: { flash: { type: 'error', message: e.message } } });
      });
  }, [search, navigate]);

  // Live re-calculation, same rules the server applies on submit (pickup / "Nostalji" address = free; promo)
  const totals = useMemo(() => {
    if (!data) return null;
    const free = form.delivery_method === 'pickup' || form.address.toLowerCase().includes(data.freeDeliveryKeyword.toLowerCase());
    let fee = free ? 0 : data.baseDeliveryFee;
    let discount = 0;
    if (data.promo) {
      if (data.promo.is_free_delivery) fee = 0;
      discount = data.promo.discount_type === 'percentage' ? data.subtotal * (data.promo.discount_value / 100) : data.promo.discount_value;
    }
    return { fee, discount, total: Math.max(0, data.subtotal + fee - discount) };
  }, [data, form.delivery_method, form.address]);

  const set = (k) => (e) => setForm((f) => ({ ...f, [k]: e.target.value }));

  const submit = async (e) => {
    e.preventDefault();
    setError(null);
    setPlacing(true);
    try {
      const d = await api.post('/checkout', form);
      await refresh();
      navigate(d.redirect, { state: { flash: { type: 'success', message: `Order ${d.order_number} placed successfully!` } } });
    } catch (err) {
      setError(err.message);
      if (err.data?.redirect) navigate(err.data.redirect, { state: { flash: { type: 'error', message: err.message } } });
    } finally {
      setPlacing(false);
    }
  };

  if (!data) return <Spinner label="Preparing checkout…" />;
  const pay = PAYMENTS.find((p) => p.id === form.payment_method);
  const option = (active) => `relative flex cursor-pointer rounded-xl border p-4 transition-colors ${active ? 'border-primary bg-primary-soft ring-1 ring-primary' : 'border-line bg-surface hover:bg-raised'}`;

  return (
    <div className="container-page py-8">
      <Breadcrumb items={[{ to: '/cart', label: 'Cart' }, { label: 'Checkout' }]} />
      <h1 className="mb-8 text-3xl font-semibold sm:text-4xl">Checkout</h1>
      <form onSubmit={submit} className="grid grid-cols-1 gap-6 lg:grid-cols-3 lg:gap-8">
        <div className="min-w-0 space-y-6 lg:col-span-2">
          {error && (
            <div role="alert" className="flex items-center gap-3 rounded-xl border border-danger-line bg-danger-soft px-4 py-3 text-sm text-danger">
              <AlertIcon className="h-5 w-5 shrink-0" /> {error}
            </div>
          )}

          <section className="card p-6" aria-labelledby="delivery-title">
            <h2 id="delivery-title" className="mb-4 flex items-center gap-3 text-lg font-semibold">
              <span className="flex h-7 w-7 items-center justify-center rounded-full bg-inverse font-sans text-xs text-on-inverse">1</span> Delivery method
            </h2>
            <div className="grid gap-3 sm:grid-cols-2">
              {[
                ['delivery', TruckIcon, 'Delivery', `₱${data.baseDeliveryFee} · Free within ${data.freeDeliveryKeyword}`],
                ['pickup', StoreIcon, 'Store pick-up', 'Free · ready in 1–3 hours'],
              ].map(([v, Icon, l, d]) => (
                <label key={v} className={option(form.delivery_method === v)}>
                  <input type="radio" name="delivery_method" value={v} checked={form.delivery_method === v} onChange={set('delivery_method')} className="sr-only" />
                  <Icon className="mr-3 h-6 w-6 shrink-0 text-primary" />
                  <span>
                    <span className="block text-sm font-semibold text-fg">{l}</span>
                    <span className="text-xs text-muted">{d}</span>
                  </span>
                </label>
              ))}
            </div>
            {form.delivery_method === 'delivery' && (
              <div className="mt-5 grid gap-3 sm:grid-cols-2">
                <label className="sm:col-span-2"><span className="mb-1.5 block text-sm font-medium">Street address</span><input className={field} placeholder="House no., street, subdivision" value={form.address} onChange={set('address')} required /></label>
                <label><span className="mb-1.5 block text-sm font-medium">City</span><input className={field} placeholder="City" value={form.city} onChange={set('city')} required /></label>
                <label><span className="mb-1.5 block text-sm font-medium">Province</span><input className={field} placeholder="Province" value={form.province} onChange={set('province')} /></label>
                <label><span className="mb-1.5 block text-sm font-medium">ZIP code</span><input className={field} placeholder="ZIP" value={form.zip} onChange={set('zip')} /></label>
                <label>
                  <span className="mb-1.5 block text-sm font-medium">Preferred time</span>
                  <select className={`${field} cursor-pointer`} value={form.preferred_time} onChange={set('preferred_time')}>
                    <option value="">Any time</option>
                    <option>9:00 AM – 12:00 PM</option>
                    <option>12:00 PM – 3:00 PM</option>
                    <option>3:00 PM – 6:00 PM</option>
                  </select>
                </label>
              </div>
            )}
            <label className="mt-3 block"><span className="mb-1.5 block text-sm font-medium">Notes <span className="font-normal text-muted">(optional)</span></span><textarea className={field} rows={2} placeholder="Landmarks, gate code, etc." value={form.delivery_notes} onChange={set('delivery_notes')} /></label>
          </section>

          <section className="card p-6" aria-labelledby="payment-title">
            <h2 id="payment-title" className="mb-4 flex items-center gap-3 text-lg font-semibold">
              <span className="flex h-7 w-7 items-center justify-center rounded-full bg-inverse font-sans text-xs text-on-inverse">2</span> Payment method
            </h2>
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
              {PAYMENTS.map((p) => (
                <label key={p.id} className={`${option(form.payment_method === p.id)} flex-col items-center gap-2 text-center`}>
                  <input type="radio" name="payment_method" value={p.id} checked={form.payment_method === p.id} onChange={set('payment_method')} className="sr-only" />
                  <span className="flex h-9 w-full items-center justify-center rounded-md bg-white px-2">
                    {p.logo ? <img src={p.logo} alt="" className="max-h-6 w-auto object-contain" /> : <CashIcon className="h-6 w-6 text-midnight" />}
                  </span>
                  <span className="text-xs font-semibold text-fg">{p.label}</span>
                </label>
              ))}
            </div>
            {form.payment_method !== 'cod' && (
              <label className="mt-4 block"><span className="mb-1.5 block text-sm font-medium">{pay.label} reference</span><input className={field} inputMode="numeric" placeholder={pay.hint} value={form.payment_reference} onChange={set('payment_reference')} required /></label>
            )}
          </section>
        </div>

        <aside className="card h-fit p-6 lg:sticky lg:top-36">
          <h2 className="text-lg font-semibold">Order summary</h2>
          <ul className="mt-5 space-y-4">
            {data.cartItems.map((ci) => (
              <li key={ci.id} className="flex items-center gap-3">
                <span className="media-thumb h-14 w-14 p-1"><img src={imgSrc(ci)} alt="" /></span>
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-medium">{ci.name}</p>
                  <p className="text-xs text-muted">{ci.qty} × {peso(ci.price)}</p>
                </div>
                <p className="text-sm font-semibold">{peso(ci.line_total)}</p>
              </li>
            ))}
          </ul>
          <dl className="mt-5 space-y-3 border-t border-line pt-5 text-sm">
            <div className="flex justify-between"><dt className="text-muted">Subtotal</dt><dd className="font-medium">{peso(data.subtotal)}</dd></div>
            <div className="flex justify-between"><dt className="text-muted">Delivery fee</dt><dd className={`font-medium ${totals.fee === 0 ? 'text-success' : ''}`}>{totals.fee === 0 ? 'Free' : peso(totals.fee)}</dd></div>
            {data.promo && (
              <div className="flex justify-between">
                <dt className="flex items-center gap-2 text-muted">Discount <span className="rounded-md bg-primary-soft px-1.5 py-0.5 font-mono text-[11px] font-semibold text-primary-ink">{data.promo.code}</span></dt>
                <dd className="font-medium text-success">−{peso(totals.discount)}</dd>
              </div>
            )}
          </dl>
          <div className="my-5 flex items-baseline justify-between border-t border-line pt-5">
            <span className="font-medium">Total</span>
            <span className="font-display text-2xl font-semibold">{peso(totals.total)}</span>
          </div>
          <button disabled={placing} className="btn btn-primary h-12 w-full text-[15px]">{placing ? 'Placing order…' : 'Place order'}</button>
          <Link to="/cart" className="btn btn-secondary mt-2 w-full">Back to cart</Link>
        </aside>
      </form>
    </div>
  );
}
