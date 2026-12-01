import { useEffect, useMemo, useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { api, CartAPI, OrdersAPI } from '../lib/api';
import { useSession } from '../context/SessionContext';
import { peso, imgSrc } from '../lib/format';
import { Spinner, PageIntro } from '../components/PageHeader';
import { Field, AddressSelect } from '../components/form/Fields';
import { PayModal } from '../components/OrderActions';
import { useToast } from '../context/ToastContext';
import { regionOf } from '../config/locations';
import { digitsOnly, mobileProblem } from '../lib/validators';
import { TruckIcon, StoreIcon, CashIcon, AlertIcon, PinIcon, CheckIcon, ClockIcon, ShieldIcon, TagIcon } from '../components/Icons';
import { site } from '../config/site';
import { POLICIES } from '../config/policies';
import { useNow, countdown } from '../components/DeliveryPromise';
import { deliveryEta, deliveryZone, etaText, serviceName, msUntilCutoff, slotReachableToday } from '../lib/deliveryEta';

const PAYMENTS = [
  { id: 'cod', label: 'Cash on Delivery', logo: null, hint: 'Pay in cash when your order arrives or at pick-up.' },
  { id: 'gcash', label: 'GCash', logo: '/images/products/gcash.png', hint: 'Pay from your GCash wallet.' },
  { id: 'maya', label: 'Maya', logo: '/images/products/maya.png', hint: 'Pay from your Maya wallet.' },
  { id: 'bank_transfer', label: 'Bank Transfer', logo: '/images/products/BDO.png', hint: 'BDO / BPI online or over-the-counter.' },
];
// Must match server/controllers/checkoutController.js → PREFERRED
const TIMES = ['Anytime', '9:00 AM – 12:00 NN', '12:00 NN – 3:00 PM', '3:00 PM – 6:00 PM', '6:00 PM – 8:00 PM'];
const NOTE_MAX = 300;
const GIFT_MAX = 200;

function Card({ step, title, subtitle, action, children }) {
  return (
    <section className="card p-5 sm:p-6" aria-labelledby={`step-${step}`}>
      <div className="mb-5 flex items-start gap-3">
        <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-primary text-sm font-semibold text-on-primary">{step}</span>
        <div className="min-w-0 flex-1">
          <h2 id={`step-${step}`} className="text-lg font-semibold leading-8">{title}</h2>
          {subtitle && <p className="text-sm text-muted">{subtitle}</p>}
        </div>
        {action}
      </div>
      {children}
    </section>
  );
}

function RadioCard({ name, value, checked, onChange, children, className = '' }) {
  return (
    <label className={`relative flex cursor-pointer rounded-xl border p-4 transition-colors has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-primary ${checked ? 'border-primary bg-primary-soft ring-1 ring-primary' : 'border-line bg-surface hover:bg-raised'} ${className}`}>
      <input type="radio" name={name} value={value} checked={checked} onChange={onChange} className="sr-only" />
      {children}
      <span className={`absolute right-3 top-3 flex h-5 w-5 items-center justify-center rounded-full border ${checked ? 'border-primary bg-primary text-on-primary' : 'border-line bg-surface'}`} aria-hidden="true">
        {checked && <CheckIcon className="h-3 w-3" />}
      </span>
    </label>
  );
}

/** Checkout (GET/POST /api/checkout, login required): 1 Method · 2 Address · 3 Additional info · 4 Payment + summary. */
export default function Checkout() {
  const { search } = useLocation();
  const navigate = useNavigate();
  const { refresh } = useSession();
  const [data, setData] = useState(null);
  const [form, setForm] = useState({
    delivery_method: 'delivery', payment_method: 'cod', payment_reference: '',
    address: '', region: '', city: '', province: '', zip: '', set_default: false,
    preferred_time: 'Anytime', delivery_notes: '', gift_note: '',
  });
  const [editing, setEditing] = useState(false);
  const [touched, setTouched] = useState(false);
  const [error, setError] = useState(null);
  const [placing, setPlacing] = useState(false);
  const [payOrder, setPayOrder] = useState(null); // online payment: the Pay now step opens right here after placing
  const [couponBusy, setCouponBusy] = useState('');
  const { showToast } = useToast();
  const [clockOffset, setClockOffset] = useState(0); // store clock − device clock
  const now = useNow(30_000, clockOffset);

  useEffect(() => {
    api
      .get(`/checkout${search}`)
      .then((d) => {
        setData(d);
        if (d.serverTime) setClockOffset(d.serverTime - Date.now());
        setForm((f) => ({ ...f, address: d.defaultAddress, region: d.defaultRegion || regionOf(d.defaultProvince), city: d.defaultCity, province: d.defaultProvince, zip: d.defaultZip }));
        if (!d.defaultAddress) setEditing(true);
      })
      .catch((e) => {
        if (e.status === 401) navigate('/login?redirect=cart', { replace: true, state: { flash: { type: 'info', title: 'Log in to continue', message: 'Please log in to checkout.' } } });
        else navigate(e.data?.redirect || '/cart', { replace: true, state: { flash: { type: 'error', message: e.message } } });
      });
  }, [search, navigate]);

  const isPickup = form.delivery_method === 'pickup';
  const wallet = form.payment_method === 'gcash' || form.payment_method === 'maya';
  const bank = form.payment_method === 'bank_transfer';

  // Live re-calculation, same rules the server applies on submit (pickup / "Paragon Village" address = free; promo)
  const totals = useMemo(() => {
    if (!data) return null;
    const free = isPickup || form.address.toLowerCase().includes(data.freeDeliveryKeyword.toLowerCase());
    let fee = free ? 0 : data.baseDeliveryFee;
    let discount = 0;
    if (data.promo) {
      if (data.promo.is_free_delivery) fee = 0;
      discount = data.promo.discount_type === 'percentage' ? data.subtotal * (data.promo.discount_value / 100) : data.promo.discount_value;
    }
    return { fee, discount, total: Math.max(0, data.subtotal + fee - discount) };
  }, [data, isPickup, form.address]);

  // Live delivery promise – same rules (lib/deliveryEta.js) the server stores on the order when it is placed
  const zone = deliveryZone(form.province, form.city);
  const left = msUntilCutoff(now);
  const sameDayToday = !isPickup && zone === 'same_day' && left > 0;
  const eta = isPickup || (form.province && form.city) ? deliveryEta({ now, method: form.delivery_method, province: form.province, city: form.city, slot: isPickup ? '' : form.preferred_time }) : null;

  const errors = useMemo(() => {
    const e = {};
    if (!isPickup) {
      if (!form.address.trim()) e.address = 'Enter your house number, street and barangay.';
      if (!form.region) e.region = 'Select a region.';
      if (!form.province) e.province = 'Select a province.';
      if (!form.city) e.city = 'Select a city.';
      if (!/^\d{4}$/.test(form.zip)) e.zip = 'ZIP code must be 4 digits.';
    }
    if (wallet) e.payment_reference = mobileProblem(form.payment_reference);
    if (bank && !/^\d{6,30}$/.test(form.payment_reference)) e.payment_reference = 'Enter the 6–30 digit account or reference number.';
    return Object.fromEntries(Object.entries(e).filter(([, v]) => v));
  }, [form, isPickup, wallet, bank]);
  const show = (k) => (touched ? errors[k] : '');

  const set = (k, transform) => (e) => setForm((f) => ({ ...f, [k]: transform ? transform(e.target.value) : e.target.value }));
  const choosePayment = (id) => setForm((f) => ({ ...f, payment_method: id, payment_reference: '' }));

  const submit = async (e) => {
    e.preventDefault();
    setTouched(true);
    setError(null);
    if (Object.keys(errors).length) {
      if (!isPickup && (errors.address || errors.region || errors.city || errors.province || errors.zip)) setEditing(true);
      setError('Please complete the highlighted fields.');
      return;
    }
    setPlacing(true);
    try {
      const d = await api.post('/checkout', { ...form, preferred_time: isPickup ? '' : form.preferred_time, payment_reference: form.payment_method === 'cod' ? '' : form.payment_reference });
      await refresh();
      const when = d.eta_text ? ` ${d.service}${isPickup ? '' : ' delivery'}: ${d.eta_text}${form.payment_method === 'cod' ? '' : ' (once paid)'}.` : '';
      if (form.payment_method !== 'cod') {
        // Pay now happens right here – the order (with the store's account details) opens in the payment step
        const order = await OrdersAPI.show(d.order_number).catch(() => null);
        if (order?.payment_accounts) {
          setPayOrder({ ...order, redirect: d.redirect, when });
          return;
        }
      }
      navigate(d.redirect, { state: { justPlaced: true, flash: { type: 'success', message: `Order ${d.order_number} placed successfully!${when}` } } });
    } catch (err) {
      setError(err.message);
      if (err.data?.redirect) navigate(err.data.redirect, { state: { flash: { type: 'error', message: err.message } } });
    } finally {
      setPlacing(false);
    }
  };

  const applyCoupon = async (code) => {
    setCouponBusy(code);
    try {
      const d = await CartAPI.ajax('select_promo', { promo_code: code });
      if (d.success) {
        setData((x) => ({ ...x, promo: d.promo }));
        showToast(`${d.promo.code} applied to this order.`, true, 'Coupon applied');
      } else showToast(d.message, false, 'Coupon not applied');
    } catch (e) {
      showToast(e.message, false, 'Coupon not applied');
    } finally {
      setCouponBusy('');
    }
  };
  const removeCoupon = async () => {
    setCouponBusy('remove');
    try {
      const d = await CartAPI.ajax('remove_promo');
      if (d.success) setData((x) => ({ ...x, promo: null }));
    } finally {
      setCouponBusy('');
    }
  };
  /** Leaving the payment step (paid or "Pay later") continues to the order page. */
  const finishPayment = (paid) => {
    const o = payOrder;
    navigate(o.redirect, {
      replace: true,
      state: {
        justPlaced: true,
        // paid: the "Payment submitted" toast + the order page banner already say it – no extra flash
        flash: paid ? null : { type: 'info', message: `Order ${o.order_number} placed. Pay within ${data.paymentDeadlineHours || 24} hours with the Pay now button below, or the order is cancelled automatically.` },
      },
    });
  };

  if (!data) return <Spinner label="Preparing checkout…" />;
  const pay = PAYMENTS.find((p) => p.id === form.payment_method);
  const fullName = data.user ? `${data.user.first_name} ${data.user.last_name}` : '';
  const addressLine = [form.address, form.city, form.province, form.zip].filter(Boolean).join(', ');

  return (
    <div className="container-page py-8">
      <PageIntro crumbs={[{ to: '/', label: 'Home' }, { to: '/cart', label: 'Cart' }, { label: 'Checkout' }]} eyebrow="Secure checkout" title="Checkout" />
      <form onSubmit={submit} noValidate className="grid grid-cols-1 gap-6 lg:grid-cols-3">
        <div className="min-w-0 space-y-6 lg:col-span-2">
          {error && (
            <div role="alert" className="flex items-start gap-3 rounded-xl border border-danger-line bg-danger-soft px-4 py-3 text-sm text-danger">
              <AlertIcon className="mt-0.5 h-5 w-5 shrink-0" /> {error}
            </div>
          )}

          {/* 1 · Delivery method */}
          <Card step={1} title="Delivery method" subtitle="Choose how you'd like to receive your order.">
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2" role="radiogroup" aria-label="Delivery method">
              <RadioCard name="delivery_method" value="delivery" checked={!isPickup} onChange={set('delivery_method')}>
                <span className="flex gap-3 pr-6">
                  <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-surface text-primary"><TruckIcon className="h-5 w-5" /></span>
                  <span>
                    <span className="block font-semibold">Delivery</span>
                    <span className="block text-xs text-muted">₱{data.baseDeliveryFee} flat fee · free in Paragon Village</span>
                    <span className="mt-1 block text-xs font-medium text-primary-ink">{left ? `Same-day in Cavite · order within ${countdown(left)}` : 'Same-day in Cavite before 2:00 PM · today’s cut-off passed'}</span>
                  </span>
                </span>
              </RadioCard>
              <RadioCard name="delivery_method" value="pickup" checked={isPickup} onChange={set('delivery_method')}>
                <span className="flex gap-3 pr-6">
                  <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-surface text-primary"><StoreIcon className="h-5 w-5" /></span>
                  <span>
                    <span className="block font-semibold">Store pick-up</span>
                    <span className="block text-xs text-muted">Always free · ready in {POLICIES.pickup.prepTime}</span>
                    <span className="mt-1 block text-xs font-medium text-primary-ink">Daily 9:00 AM – 8:00 PM</span>
                  </span>
                </span>
              </RadioCard>
            </div>
          </Card>

          {/* 2 · Address */}
          <Card
            step={2}
            title={isPickup ? 'Pick-up location' : 'Delivery address'}
            subtitle={isPickup ? 'Bring your order number and a valid ID.' : 'Where should we deliver your gear?'}
            action={!isPickup && !editing && form.address ? (
              <button type="button" onClick={() => setEditing(true)} className="btn btn-secondary h-9 shrink-0 px-3.5 text-sm">Edit address</button>
            ) : null}
          >
            {isPickup ? (
              <div className="flex items-start gap-3 rounded-xl border border-line bg-subtle p-4 text-sm">
                <PinIcon className="mt-0.5 h-5 w-5 shrink-0 text-primary" />
                <div>
                  <p className="font-semibold">{site.name} Store</p>
                  <p className="text-muted">{site.address}</p>
                  <p className="mt-1.5 flex items-center gap-1.5 text-muted"><ClockIcon className="h-4 w-4" /> Ready {POLICIES.pickup.prepTime} after the store sees your order · orders after {POLICIES.pickup.lastOrder} are ready the next morning</p>
                  <a href={site.mapsUrl} target="_blank" rel="noreferrer" className="mt-2 inline-block font-medium text-primary-ink hover:text-primary-hover">Get directions →</a>
                </div>
              </div>
            ) : !editing ? (
              <div className="rounded-xl border border-primary-soft-line bg-primary-soft/40 p-4 text-sm">
                <div className="flex flex-wrap items-center gap-2">
                  <p className="font-semibold">{fullName}</p>
                  <span className="rounded-full bg-primary px-2 py-0.5 text-[11px] font-semibold text-on-primary">Default</span>
                </div>
                {data.user?.phone && <p className="text-muted">{data.user.phone}</p>}
                <p className="mt-1 text-fg">{addressLine}</p>
                {data.savedAddresses?.length > 1 && (
                  <label className="mt-3 block">
                    <span className="mb-1 block text-xs font-medium text-muted">Or deliver to a saved address</span>
                    <select
                      className="field h-10 cursor-pointer text-sm"
                      value=""
                      onChange={(e) => {
                        const a = data.savedAddresses.find((x) => String(x.id ?? x._id) === e.target.value);
                        if (a) setForm((f) => ({ ...f, address: a.address, region: a.region || regionOf(a.province), city: a.city, province: a.province, zip: a.zip }));
                      }}
                    >
                      <option value="">Choose a saved address…</option>
                      {data.savedAddresses.map((a) => (
                        <option key={a.id ?? a._id} value={a.id ?? a._id}>{a.label ? `${a.label} – ` : ''}{a.address}, {a.city}</option>
                      ))}
                    </select>
                  </label>
                )}
              </div>
            ) : (
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <Field label="House no., street & barangay" htmlFor="co-address" error={show('address')} className="sm:col-span-2" required>
                  <input id="co-address" className={`field ${show('address') ? 'border-danger' : ''}`} placeholder="Blk 1 Lot 2, Paragon Village, Brgy. Cabuco" value={form.address} onChange={set('address')} maxLength={150} />
                </Field>
                <AddressSelect idPrefix="co" region={form.region} province={form.province} city={form.city} errors={{ region: show('region'), province: show('province'), city: show('city') }} onChange={({ region, province, city }) => setForm((f) => ({ ...f, region, province, city }))} />
                <Field label="ZIP code" htmlFor="co-zip" error={show('zip')} required>
                  <input id="co-zip" className={`field ${show('zip') ? 'border-danger' : ''}`} inputMode="numeric" placeholder="4114" maxLength={4} value={form.zip} onChange={set('zip', (v) => digitsOnly(v, 4))} />
                </Field>
              </div>
            )}
            {!isPickup && (editing || !form.address) && (
              <div className="mt-5 flex flex-col gap-3 border-t border-line pt-4 sm:flex-row sm:items-center sm:justify-between">
                <label className="flex cursor-pointer items-center gap-2.5 text-sm">
                  <input type="checkbox" checked={form.set_default} onChange={(e) => setForm((f) => ({ ...f, set_default: e.target.checked }))} className="h-4 w-4 accent-primary" />
                  Set as default delivery address
                </label>
                {data.defaultAddress && (
                  <button type="button" onClick={() => (!Object.keys(errors).some((k) => ['address', 'region', 'city', 'province', 'zip'].includes(k)) ? setEditing(false) : setTouched(true))} className="btn btn-primary h-10 px-5 text-sm sm:w-auto">Use this address</button>
                )}
              </div>
            )}
            {!isPickup && !editing && form.address && (
              <label className="mt-4 flex cursor-pointer items-center gap-2.5 text-sm">
                <input type="checkbox" checked={form.set_default} onChange={(e) => setForm((f) => ({ ...f, set_default: e.target.checked }))} className="h-4 w-4 accent-primary" />
                Set as default delivery address
              </label>
            )}
          </Card>

          {/* 3 · Additional information */}
          <Card step={3} title="Additional information" subtitle="Optional details to help us deliver smoothly.">
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              {!isPickup && (
                <Field label="Preferred delivery time" htmlFor="co-time" help={sameDayToday ? 'Slots marked “tomorrow” can no longer be reached today.' : zone === 'same_day' && !isPickup ? 'Same-day slots apply to orders placed before 2:00 PM – this order arrives tomorrow.' : 'The rider aims for this window on your delivery day.'}>
                  <select id="co-time" className="field cursor-pointer" value={form.preferred_time} onChange={set('preferred_time')}>
                    {TIMES.map((t) => <option key={t} value={t}>{t}{sameDayToday && !slotReachableToday(t, now) ? ' (tomorrow)' : ''}</option>)}
                  </select>
                </Field>
              )}
              <Field label={isPickup ? 'Pick-up notes' : 'Delivery notes'} htmlFor="co-notes" help={`${form.delivery_notes.length}/${NOTE_MAX}`} className={isPickup ? 'sm:col-span-2' : ''}>
                <textarea id="co-notes" rows={3} maxLength={NOTE_MAX} className="field min-h-[88px] py-2.5" placeholder={isPickup ? 'e.g. My brother Mark will pick up the order.' : 'e.g. Landmark: blue gate near the basketball court. Please call before arriving.'} value={form.delivery_notes} onChange={set('delivery_notes')} />
              </Field>
              <Field label="Gift note" htmlFor="co-gift" help={`Printed on a card inside the box · ${form.gift_note.length}/${GIFT_MAX}`} className="sm:col-span-2">
                <textarea id="co-gift" rows={2} maxLength={GIFT_MAX} className="field min-h-[68px] py-2.5" placeholder="e.g. Happy birthday, Migs! Enjoy the new setup. 🎮" value={form.gift_note} onChange={set('gift_note')} />
              </Field>
            </div>
          </Card>

          {/* 4 · Payment */}
          <Card step={4} title="Payment method" subtitle="All payments are confirmed by our team before dispatch.">
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2" role="radiogroup" aria-label="Payment method">
              {PAYMENTS.map((p) => (
                <RadioCard key={p.id} name="payment_method" value={p.id} checked={form.payment_method === p.id} onChange={() => choosePayment(p.id)}>
                  <span className="flex items-center gap-3 pr-6">
                    <span className="flex h-10 w-14 shrink-0 items-center justify-center rounded-lg border border-line bg-white p-1.5">
                      {p.logo ? <img src={p.logo} alt="" className="max-h-full max-w-full object-contain" /> : <CashIcon className="h-5 w-5 text-[#0B79B8]" />}
                    </span>
                    <span>
                      <span className="block font-semibold">{p.label}</span>
                      <span className="block text-xs text-muted">{p.hint}</span>
                    </span>
                  </span>
                </RadioCard>
              ))}
            </div>
            {wallet && (
              <Field label={`${pay.label} mobile number`} htmlFor="co-ref" error={show('payment_reference')} help="The number you will pay from, so we can match your payment. 11 digits, e.g. 09123456789" className="mt-4" required>
                <input id="co-ref" className={`field ${show('payment_reference') ? 'border-danger' : ''}`} type="tel" inputMode="numeric" maxLength={11} placeholder="09123456789" value={form.payment_reference} onChange={set('payment_reference', (v) => digitsOnly(v, 11))} />
              </Field>
            )}
            {bank && (
              <Field label="Your bank account number" htmlFor="co-ref" error={show('payment_reference')} help="The account you will transfer from, so we can match your payment." className="mt-4" required>
                <input id="co-ref" className={`field ${show('payment_reference') ? 'border-danger' : ''}`} inputMode="numeric" maxLength={30} placeholder="e.g. 001234567890" value={form.payment_reference} onChange={set('payment_reference', (v) => digitsOnly(v, 30))} />
              </Field>
            )}
            {form.payment_method !== 'cod' && (
              <p className="mt-3 rounded-lg bg-accent-soft px-3 py-2.5 text-xs text-accent-ink">
                <span>When you tap <b>Place order &amp; pay</b>, our {pay.label} account details appear right here – send the amount and enter your reference number to finish. We confirm your order once the payment is verified.</span>
              </p>
            )}
            {form.payment_method === 'cod' && (
              <p className="mt-4 rounded-lg bg-subtle px-3 py-2.5 text-xs text-muted">Please prepare the exact amount. Our rider or cashier will issue an official receipt.</p>
            )}
          </Card>
        </div>

        <aside className="card h-fit p-6 lg:sticky lg:top-36">
          <h2 className="text-lg font-semibold">Order summary</h2>
          <ul className="mt-5 space-y-4">
            {data.cartItems.map((ci) => (
              <li key={ci.key || ci.id} className="flex items-center gap-3">
                <span className="media-thumb h-14 w-14 p-1"><img src={imgSrc(ci)} alt="" /></span>
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-medium">{ci.name}</p>
                  <p className="text-xs text-muted">{ci.qty} × {peso(ci.price)}</p>
                </div>
                <p className="text-sm font-semibold">{peso(ci.line_total)}</p>
              </li>
            ))}
          </ul>
          <div className="mt-5 border-t border-line pt-5">
            <p className="mb-2 flex items-center gap-2 text-sm font-medium"><TagIcon className="h-4 w-4 text-primary" /> Coupon</p>
            {data.claimedCoupons?.length ? (
              <div className="space-y-2" role="group" aria-label="Your claimed coupons">
                {data.claimedCoupons.map((cc) => {
                  const on = data.promo?.code === cc.code;
                  return (
                    <button key={cc.code} type="button" disabled={Boolean(couponBusy)} aria-pressed={on} onClick={() => (on ? removeCoupon() : applyCoupon(cc.code))} className={`flex w-full items-center justify-between gap-2 rounded-lg border px-3 py-2.5 text-left text-xs font-medium transition-colors ${on ? 'border-primary bg-primary-soft text-fg' : 'border-line hover:bg-raised'}`}>
                      <span className="min-w-0">
                        <span className="block font-mono font-semibold">{cc.code}</span>
                        <span className="block text-muted">{cc.is_free_delivery && !cc.discount_value ? 'Free delivery' : cc.discount_type === 'percentage' ? `${cc.discount_value}% off` : `₱${cc.discount_value} off`}</span>
                      </span>
                      <span className={`shrink-0 ${on ? 'text-danger' : 'text-primary-ink'}`}>{couponBusy === cc.code ? 'Applying…' : on ? (couponBusy === 'remove' ? 'Removing…' : 'Remove') : 'Apply'}</span>
                    </button>
                  );
                })}
                <p className="text-[11px] text-muted">One coupon per order.</p>
              </div>
            ) : (
              <p className="text-xs text-muted">No claimed coupons – claim one on the <Link to="/" className="font-medium text-primary-ink">home page</Link>.</p>
            )}
          </div>
          <dl className="mt-5 space-y-3 border-t border-line pt-5 text-sm">
            <div className="flex justify-between"><dt className="text-muted">Subtotal</dt><dd className="font-medium">{peso(data.subtotal)}</dd></div>
            <div className="flex justify-between"><dt className="text-muted">{isPickup ? 'Pick-up' : 'Delivery fee'}</dt><dd className={`font-medium ${totals.fee === 0 ? 'text-success' : ''}`}>{totals.fee === 0 ? 'Free' : peso(totals.fee)}</dd></div>
            {data.promo && (
              <div className="flex justify-between">
                <dt className="flex items-center gap-2 text-muted">Discount <span className="rounded-md bg-primary-soft px-1.5 py-0.5 font-mono text-[11px] font-semibold text-primary-ink">{data.promo.code}</span></dt>
                <dd className="font-medium text-success">−{peso(totals.discount)}</dd>
              </div>
            )}
          </dl>
          <div className={`mt-5 flex items-start gap-3 rounded-xl px-3.5 py-3 text-sm ${eta?.same_day ? 'bg-primary-soft' : 'bg-subtle'}`} aria-live="polite">
            {isPickup ? <StoreIcon className="mt-0.5 h-4.5 w-4.5 shrink-0 text-primary" /> : <TruckIcon className="mt-0.5 h-4.5 w-4.5 shrink-0 text-primary" />}
            {eta ? (
              <div className="min-w-0">
                <p className="text-xs text-muted">{isPickup ? 'Ready for pick-up' : 'Estimated delivery'} · <span className="font-semibold text-primary-ink">{serviceName(eta)}</span></p>
                <p className="font-semibold text-fg">{etaText(eta, now)}</p>
                {form.payment_method !== 'cod' && <p className="mt-0.5 text-xs text-muted">Counted from when you pay{eta.same_day ? ` – pay within ${countdown(left)} to keep same-day` : ''}.</p>}
                {!isPickup && zone === 'same_day' && !eta.same_day && left === 0 && <p className="mt-0.5 text-xs text-muted">Today’s 2:00 PM same-day cut-off has passed.</p>}
              </div>
            ) : (
              <p className="text-xs text-muted">Choose your province and city to see the delivery date.</p>
            )}
          </div>
          <div className="my-5 flex items-baseline justify-between border-t border-line pt-5">
            <span className="font-medium">Total</span>
            <span className="font-display text-2xl font-semibold">{peso(totals.total)}</span>
          </div>
          <button disabled={placing} className="btn btn-primary h-12 w-full text-[15px]">{placing ? 'Placing order…' : form.payment_method === 'cod' ? 'Place order' : 'Place order & pay'}</button>
          <Link to="/cart" className="btn btn-secondary mt-2 w-full">Back to cart</Link>
          <p className="mt-4 flex items-start gap-2 text-xs text-muted"><ShieldIcon className="h-4 w-4 shrink-0 text-primary" /> Brand-new items with official warranty. 7-day replacement for defective units.</p>
        </aside>
      </form>
      {payOrder && <PayModal order={payOrder} laterLabel="Pay later" intro={`Order ${payOrder.order_number} is placed and your items are reserved. Pay now to finish – the seller confirms your order once the payment is verified.`} onClose={() => finishPayment(false)} onDone={() => {}} onSubmitted={() => finishPayment(true)} />}
    </div>
  );
}
