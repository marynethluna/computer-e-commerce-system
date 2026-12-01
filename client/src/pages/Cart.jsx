import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { CartAPI } from '../lib/api';
import { useSession } from '../context/SessionContext';
import { useToast } from '../context/ToastContext';
import { useConfirm } from '../context/ConfirmContext';
import { peso, money, imgSrc, FALLBACK_IMG, brandOf, stockInfo, toneText } from '../lib/format';
import { Spinner, ErrorState, EmptyState, PageIntro } from '../components/PageHeader';
import { CartIcon, TrashIcon, MinusIcon, PlusIcon, TagIcon, ChevronDown } from '../components/Icons';

/**
 * Port of Project A resources/views/cart/index.blade.php + its inline script:
 *  - server data from GET /api/cart (CartController@index)
 *  - checkbox selection + recalc() done client-side (same formula as the Blade JS)
 *  - qty / remove / coupon via POST /api/cart-ajax actions
 *  - "Proceed to Checkout" submits the selected line keys (sel[]) to /checkout
 *  - HEXORA: a line is identified by its KEY ("19", or "47:SKU" for a chosen variation), so two variations of
 *    one product are separate lines with their own price and stock limit
 */
const K = (ci) => ci.key ?? String(ci.id);
export default function Cart() {
  const navigate = useNavigate();
  const { isLoggedIn, setCartCount } = useSession();
  const { showToast } = useToast();
  const confirm = useConfirm();

  const [data, setData] = useState(null);
  const [error, setError] = useState(null);
  const [items, setItems] = useState([]);
  const [selected, setSelected] = useState(new Set());
  const [promo, setPromo] = useState(null);
  const [busyId, setBusyId] = useState(null);

  const load = useCallback(async () => {
    setError(null);
    try {
      const d = await CartAPI.index();
      setData(d);
      setItems(d.cartItems);
      setSelected(new Set(d.cartItems.filter((c) => c.selected).map(K)));
      setPromo(d.promo);
      setCartCount(d.cartItems.length);
    } catch (e) {
      setError(e.message);
    }
  }, [setCartCount]);

  useEffect(() => {
    load();
  }, [load]);

  /* recalc() – identical to Project A's Blade script */
  const totals = useMemo(() => {
    let st = 0;
    let cnt = 0;
    for (const it of items) if (selected.has(K(it))) { st += it.price * it.qty; cnt++; }
    let df = data?.isFreeDeliveryZone ? 0 : cnt === 0 ? 0 : (data?.baseDeliveryFee ?? 50);
    if (promo && promo.is_free_delivery) df = 0;
    let d = 0;
    if (promo) d = promo.discount_type === 'percentage' ? st * (promo.discount_value / 100) : promo.discount_value;
    if (cnt === 0) df = 0;
    return { st, cnt, df, d, total: Math.max(0, st + df - d) };
  }, [items, selected, promo, data]);

  const buyable = items.filter((i) => !i.unavailable);
  const allChecked = buyable.length > 0 && totals.cnt === buyable.length;
  const toggleAll = (checked) => setSelected(checked ? new Set(buyable.map(K)) : new Set());
  const toggle = (id) => setSelected((s) => { const n = new Set(s); n.has(id) ? n.delete(id) : n.add(id); return n; });

  const updateQty = async (key, delta) => {
    const it = items.find((i) => K(i) === key);
    if (!it) return;
    const q = it.qty + delta;
    if (q < 1) return;
    setBusyId(key);
    try {
      const d = await CartAPI.ajax('update', { key, qty: q });
      if (d.success) {
        if (d.qty !== q) showToast(d.available > 0 ? `Only ${d.available} unit${d.available > 1 ? 's' : ''} available${it.variation ? ` for ${it.variation}` : ' for this item'}.` : 'This item is out of stock.', false, 'Stock limit reached');
        setItems((L) => L.map((i) => (K(i) === key ? { ...i, qty: d.qty, stock: d.available ?? i.stock, line_total: i.price * d.qty } : i)));
      }
    } finally {
      setBusyId(null);
    }
  };

  const removeItem = async (key) => {
    if (!(await confirm({ title: 'Remove item?', message: 'This item will be removed from your cart.', confirmText: 'Remove', danger: true }))) return;
    const d = await CartAPI.ajax('remove', { key });
    if (d.success) {
      const left = items.filter((i) => K(i) !== key);
      setItems(left);
      setSelected((s) => { const n = new Set(s); n.delete(key); return n; });
      setCartCount(left.length);
      if (left.length === 0) load(); // Project A: location.reload()
    }
  };

  const clearAll = async () => {
    if (!(await confirm({ title: 'Clear all?', message: 'Every item will be removed from your cart.', confirmText: 'Clear Cart', danger: true }))) return;
    await CartAPI.clear();
    setCartCount(0);
    load();
  };

  const applyCoupon = async (code) => {
    const d = await CartAPI.ajax('select_promo', { promo_code: code });
    if (d.success) {
      setPromo(d.promo);
      showToast(`${d.promo.code} applied to your selected items.`, true, 'Coupon applied');
    } else showToast(d.message, false, 'Coupon not applied');
  };

  const removeCoupon = async () => {
    const d = await CartAPI.ajax('remove_promo');
    if (d.success) setPromo(null);
  };

  const checkout = (e) => {
    e.preventDefault();
    if (selected.size === 0) return showToast('Please select at least one item before checkout.', false, 'No items selected');
    const qs = new URLSearchParams();
    const short = items.find((i) => selected.has(K(i)) && i.qty > i.stock);
    if (short) return showToast(short.stock > 0 ? `Only ${short.stock} left of ${short.name}${short.variation ? ` (${short.variation})` : ''}. Lower the quantity to continue.` : `${short.name}${short.variation ? ` (${short.variation})` : ''} is out of stock. Remove it to continue.`, false, 'Not enough stock');
    items.filter((i) => selected.has(K(i))).forEach((i) => qs.append('sel[]', K(i)));
    navigate(`/checkout?${qs}`);
  };

  if (error) return <div className="container-page py-10"><ErrorState message={error} onRetry={load} /></div>;
  if (!data) return <Spinner label="Loading your cart…" />;

  const qtyBtn = 'flex h-full w-9 items-center justify-center text-muted transition-colors hover:text-fg';

  return (
    <div className="container-page py-8">
      <PageIntro
        crumbs={[{ to: '/', label: 'Home' }, { label: 'Shopping cart' }]}
        eyebrow="Your cart"
        title="Shopping cart"
        aside={items.length > 0 && <p className="text-sm text-muted">{items.length} item{items.length !== 1 ? 's' : ''}</p>}
      />

      {items.length === 0 ? (
        <EmptyState icon={CartIcon} title="Your cart is empty" text="Browse our components and peripherals to start your next build." action={{ to: '/products', label: 'Explore products' }} />
      ) : (
        <form onSubmit={checkout} className="grid grid-cols-1 gap-6 lg:grid-cols-3">
          <div className="min-w-0 lg:col-span-2">
            <div className="card overflow-hidden">
              <div className="flex items-center justify-between border-b border-line bg-subtle px-5 py-3.5">
                <label htmlFor="selectAll" className="flex cursor-pointer items-center gap-3 text-sm font-medium text-fg">
                  <input type="checkbox" id="selectAll" checked={allChecked} onChange={(e) => toggleAll(e.target.checked)} className="h-4 w-4" />
                  Select all ({items.length})
                </label>
                <button type="button" onClick={clearAll} className="inline-flex items-center gap-1.5 text-sm font-medium text-danger hover:underline">
                  <TrashIcon className="h-4 w-4" /> Clear cart
                </button>
              </div>

              <ul className="divide-y divide-line">
                {items.map((ci) => {
                  const key = K(ci);
                  const st = stockInfo(ci.stock);
                  const short = !ci.unavailable && ci.qty > ci.stock;
                  return (
                    <li key={key} className={`flex gap-3 p-4 transition-colors sm:gap-4 sm:p-5 ${selected.has(key) ? '' : 'bg-subtle/60'}`}>
                      <input type="checkbox" checked={selected.has(key)} disabled={ci.unavailable} onChange={() => toggle(key)} aria-label={`Select ${ci.name}`} className="mt-6 h-4 w-4 shrink-0 disabled:opacity-40 sm:mt-9" />
                      <Link to={`/product/${ci.slug || ci.id}`} className="media-thumb h-16 w-16 p-1.5 sm:h-24 sm:w-24 sm:p-2">
                        <img src={imgSrc(ci)} onError={(e) => { e.currentTarget.src = FALLBACK_IMG; }} alt={ci.name} />
                      </Link>
                      <div className="flex min-w-0 flex-1 flex-col gap-3 sm:flex-row sm:justify-between">
                        <div className="min-w-0">
                          <p className="text-[11px] font-semibold uppercase tracking-[0.1em] text-faint">{brandOf(ci)} · {ci.category}</p>
                          <Link to={`/product/${ci.slug || ci.id}`} className="mt-0.5 block font-medium text-fg hover:text-primary-ink">{ci.name}</Link>
                          {ci.variation && (
                            <p className="mt-1 inline-flex max-w-full flex-wrap items-center gap-x-1.5 rounded-md bg-raised px-2 py-0.5 text-xs text-fg">
                              {ci.attributes?.length ? ci.attributes.map((a) => <span key={a.name}><span className="text-muted">{a.name}:</span> {a.value}</span>) : ci.variation}
                            </p>
                          )}
                          {ci.unavailable ? (
                            <p className="mt-1 text-xs font-medium text-danger">No longer available – please remove it{ci.sku ? '' : ' and choose an option on the product page'}.</p>
                          ) : short ? (
                            <p className="mt-1 text-xs font-medium text-danger">{ci.stock > 0 ? `Only ${ci.stock} left – lower the quantity` : 'Out of stock'}</p>
                          ) : (
                            <p className={`mt-1 text-xs font-medium ${toneText[st.tone]}`}>{st.label}</p>
                          )}
                          <p className="mt-1 text-sm text-muted">{peso(ci.price)} each</p>
                        </div>
                        <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2 sm:flex-col sm:flex-nowrap sm:items-end">
                          <p className="font-display text-lg font-semibold text-fg">₱{money(ci.price * ci.qty)}</p>
                          <div className="flex items-center gap-2">
                            <span className={`inline-flex h-9 items-center rounded-lg border border-line bg-surface ${busyId === key ? 'opacity-60' : ''}`}>
                              <button type="button" className={qtyBtn} onClick={() => updateQty(key, -1)} aria-label={`Decrease quantity of ${ci.name}`}><MinusIcon className="h-3.5 w-3.5" /></button>
                              <span className="w-9 border-x border-line text-center text-sm font-semibold leading-9" aria-live="polite">{ci.qty}</span>
                              <button type="button" className={`${qtyBtn} disabled:opacity-40`} disabled={ci.qty >= ci.stock} onClick={() => updateQty(key, 1)} aria-label={`Increase quantity of ${ci.name}`}><PlusIcon className="h-3.5 w-3.5" /></button>
                            </span>
                            <button type="button" onClick={() => removeItem(key)} className="flex h-9 w-9 items-center justify-center rounded-lg text-muted transition-colors hover:bg-danger-soft hover:text-danger" aria-label={`Remove ${ci.name}`} title="Remove">
                              <TrashIcon className="h-4 w-4" />
                            </button>
                          </div>
                        </div>
                      </div>
                    </li>
                  );
                })}
              </ul>
            </div>
            <Link to="/products" className="mt-4 inline-flex text-sm font-medium text-primary-ink hover:text-primary-hover">← Continue shopping</Link>
          </div>

          <aside className="card h-fit p-6 lg:sticky lg:top-36">
            <h2 className="text-lg font-semibold">Order summary</h2>
            <dl className="mt-5 space-y-3 text-sm">
              <div className="flex justify-between"><dt className="text-muted">Selected items</dt><dd className="font-medium">{totals.cnt}</dd></div>
              <div className="flex justify-between"><dt className="text-muted">Subtotal</dt><dd className="font-medium">{peso(totals.st)}</dd></div>
              <div className="flex justify-between"><dt className="text-muted">Delivery fee</dt><dd className={`font-medium ${totals.df === 0 ? 'text-success' : ''}`}>{totals.df === 0 ? 'Free' : peso(totals.df)}</dd></div>
              {promo && (
                <div className="flex items-center justify-between">
                  <dt className="flex items-center gap-2 text-muted">
                    Discount
                    <span className="rounded-md bg-primary-soft px-1.5 py-0.5 font-mono text-[11px] font-semibold text-primary-ink">{promo.code}</span>
                    <button type="button" onClick={removeCoupon} className="text-xs font-medium text-danger hover:underline">Remove</button>
                  </dt>
                  <dd className="font-medium text-success">−{peso(totals.d)}</dd>
                </div>
              )}
            </dl>
            <div className="mt-5 flex items-baseline justify-between border-t border-line pt-5">
              <span className="font-medium">Total</span>
              <span className="font-display text-2xl font-semibold">{peso(totals.total)}</span>
            </div>

            <details className="group mt-5 rounded-xl border border-line">
              <summary className="flex cursor-pointer list-none items-center justify-between px-4 py-3 text-sm font-medium text-fg [&::-webkit-details-marker]:hidden">
                <span className="flex items-center gap-2"><TagIcon className="h-4 w-4 text-primary" /> Apply a coupon</span>
                <ChevronDown className="h-4 w-4 text-muted transition-transform group-open:rotate-180" />
              </summary>
              <div className="border-t border-line px-4 py-3">
                {!isLoggedIn ? (
                  <p className="text-xs text-muted">Log in to use your claimed coupons.</p>
                ) : data.claimedCoupons.length === 0 ? (
                  <p className="text-xs text-muted">No claimed coupons yet — claim one on the <Link to="/" className="font-medium text-primary-ink">home page</Link>.</p>
                ) : (
                  <div className="space-y-2">
                    {data.claimedCoupons.map((cc) => (
                      <button key={cc.code} type="button" onClick={() => applyCoupon(cc.code)} className={`flex w-full items-center justify-between rounded-lg border px-3 py-2.5 text-xs font-medium transition-colors ${promo?.code === cc.code ? 'border-primary bg-primary-soft text-fg' : 'border-line hover:bg-raised'}`}>
                        <span className="font-mono font-semibold">{cc.code}</span>
                        <span className="text-muted">{cc.is_free_delivery && !cc.discount_value ? 'Free delivery' : cc.discount_type === 'percentage' ? `${cc.discount_value}% off` : `₱${cc.discount_value} off`}</span>
                      </button>
                    ))}
                  </div>
                )}
              </div>
            </details>

            <div className="mt-5 space-y-2">
              {isLoggedIn ? (
                <button type="submit" className="btn btn-primary h-12 w-full text-[15px]">Proceed to checkout</button>
              ) : (
                <Link to="/login?redirect=cart" className="btn btn-primary h-12 w-full text-[15px]">Log in to checkout</Link>
              )}
            </div>
            <p className="mt-4 text-center text-xs text-muted">Only selected items are included in your total.</p>
          </aside>
        </form>
      )}
    </div>
  );
}
