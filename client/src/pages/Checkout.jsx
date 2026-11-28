import { useEffect, useMemo, useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { api } from '../lib/api';
import { useSession } from '../context/SessionContext';
import { peso, imgSrc } from '../lib/format';
import { Spinner } from '../components/PageHeader';

const PAYMENTS = [
  { id: 'cod', label: 'Cash on Delivery', logo: null, hint: 'Pay when your order arrives' },
  { id: 'gcash', label: 'GCash', logo: '/images/products/gcash.png', hint: '11-digit GCash number' },
  { id: 'maya', label: 'Maya', logo: '/images/products/maya.png', hint: '11-digit Maya number' },
  { id: 'bank_transfer', label: 'Bank Transfer', logo: '/images/products/BDO.png', hint: 'Bank account number' },
];

const field = 'w-full rounded-xl border border-line bg-white px-4 py-3 text-sm placeholder-faint focus:border-leaf focus:outline-none focus:ring-2 focus:ring-leaf/40';

/** Port of Project A CheckoutController@index view + @store submit (customer.auth protected). */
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

  if (!data) return <Spinner label="Preparing checkout..." />;
  const pay = PAYMENTS.find((p) => p.id === form.payment_method);

  return (
    <div className="mx-auto max-w-7xl px-6 py-8">
      <h1 className="mb-6 text-2xl font-black">Checkout</h1>
      <form onSubmit={submit} className="grid gap-6 lg:grid-cols-3">
        <div className="space-y-5 lg:col-span-2">
          {error && <div className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">{error}</div>}

          <section className="rounded-xl border border-line-soft bg-white p-5">
            <h2 className="mb-3 font-black">1. Delivery Method</h2>
            <div className="grid grid-cols-2 gap-3">
              {[['delivery', '🚚 Delivery', `₱${data.baseDeliveryFee} · FREE within ${data.freeDeliveryKeyword}`], ['pickup', '🏬 Store Pick-Up', 'Free · ready in 1–3 hours']].map(([v, l, d]) => (
                <label key={v} className={`cursor-pointer rounded-xl border px-4 py-3 transition-all ${form.delivery_method === v ? 'border-brand bg-mint' : 'border-line hover:bg-page'}`}>
                  <input type="radio" name="delivery_method" value={v} checked={form.delivery_method === v} onChange={set('delivery_method')} className="sr-only" />
                  <span className="block text-sm font-black">{l}</span>
                  <span className="text-[11px] text-muted">{d}</span>
                </label>
              ))}
            </div>
            {form.delivery_method === 'delivery' && (
              <div className="mt-4 grid gap-3 sm:grid-cols-2">
                <input className={`${field} sm:col-span-2`} placeholder="Street address *" value={form.address} onChange={set('address')} required />
                <input className={field} placeholder="City *" value={form.city} onChange={set('city')} required />
                <input className={field} placeholder="Province" value={form.province} onChange={set('province')} />
                <input className={field} placeholder="ZIP" value={form.zip} onChange={set('zip')} />
                <select className={field} value={form.preferred_time} onChange={set('preferred_time')}>
                  <option value="">Preferred delivery time</option>
                  <option>9:00 AM – 12:00 PM</option>
                  <option>12:00 PM – 3:00 PM</option>
                  <option>3:00 PM – 6:00 PM</option>
                </select>
              </div>
            )}
            <textarea className={`${field} mt-3`} rows={2} placeholder="Delivery notes (optional)" value={form.delivery_notes} onChange={set('delivery_notes')} />
          </section>

          <section className="rounded-xl border border-line-soft bg-white p-5">
            <h2 className="mb-3 font-black">2. Payment Method</h2>
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
              {PAYMENTS.map((p) => (
                <label key={p.id} className={`flex cursor-pointer flex-col items-center gap-2 rounded-xl border px-3 py-3 text-center transition-all ${form.payment_method === p.id ? 'border-brand bg-mint' : 'border-line hover:bg-page'}`}>
                  <input type="radio" name="payment_method" value={p.id} checked={form.payment_method === p.id} onChange={set('payment_method')} className="sr-only" />
                  <span className="flex h-8 items-center">{p.logo ? <img src={p.logo} alt="" className="h-7 w-auto object-contain" /> : <span className="text-2xl">💵</span>}</span>
                  <span className="text-xs font-black">{p.label}</span>
                </label>
              ))}
            </div>
            {form.payment_method !== 'cod' && (
              <input className={`${field} mt-3`} inputMode="numeric" placeholder={pay.hint} value={form.payment_reference} onChange={set('payment_reference')} required />
            )}
          </section>
        </div>

        <aside className="h-fit rounded-xl border border-line-soft bg-white p-5 lg:sticky lg:top-28">
          <h2 className="mb-4 text-lg font-black">Order Summary</h2>
          <ul className="mb-4 space-y-3">
            {data.cartItems.map((ci) => (
              <li key={ci.id} className="flex items-center gap-3">
                <img src={imgSrc(ci)} alt="" className="h-12 w-12 rounded-lg border border-line-soft object-contain p-0.5" />
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-bold">{ci.name}</p>
                  <p className="text-xs text-muted">{ci.qty} × {peso(ci.price)}</p>
                </div>
                <p className="text-sm font-black">{peso(ci.line_total)}</p>
              </li>
            ))}
          </ul>
          <div className="space-y-2 border-t border-line pt-3 text-sm">
            <div className="flex justify-between"><span className="text-muted">Subtotal</span><span className="font-bold">{peso(data.subtotal)}</span></div>
            <div className="flex justify-between"><span className="text-muted">Delivery Fee</span><span className={`font-bold ${totals.fee === 0 ? 'text-green-600' : ''}`}>{totals.fee === 0 ? 'FREE' : peso(totals.fee)}</span></div>
            {data.promo && <div className="flex justify-between"><span>Discount <span className="ml-1 rounded-full bg-mint px-2 py-0.5 text-[11px] font-bold text-brand">{data.promo.code}</span></span><span className="font-bold text-red-500">-{peso(totals.discount)}</span></div>}
          </div>
          <div className="my-4 flex justify-between border-t border-line pt-3 text-lg font-black"><span>Total</span><span className="text-brand">{peso(totals.total)}</span></div>
          <button disabled={placing} className="w-full rounded-xl bg-brand py-3 font-bold text-white hover:bg-brand-dark disabled:opacity-60">{placing ? 'Placing order…' : 'Place Order'}</button>
          <Link to="/cart" className="mt-2 block w-full rounded-xl border border-line py-2.5 text-center text-sm font-bold hover:bg-mint">Back to Cart</Link>
        </aside>
      </form>
    </div>
  );
}
