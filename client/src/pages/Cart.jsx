import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { CartAPI } from '../lib/api';
import { useSession } from '../context/SessionContext';
import { useToast } from '../context/ToastContext';
import { useConfirm } from '../context/ConfirmContext';
import { peso, money, imgSrc, FALLBACK_IMG } from '../lib/format';
import { Spinner, ErrorState } from '../components/PageHeader';

/**
 * Port of Project A resources/views/cart/index.blade.php + its inline script:
 *  - server data from GET /api/cart (CartController@index)
 *  - checkbox selection + recalc() done client-side (same formula as the Blade JS)
 *  - qty / remove / coupon via POST /api/cart-ajax actions
 *  - "Proceed to Checkout" submits the selected ids (sel[]) to /checkout
 */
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
      setSelected(new Set(d.cartItems.filter((c) => c.selected).map((c) => c.id)));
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
    for (const it of items) if (selected.has(it.id)) { st += it.price * it.qty; cnt++; }
    let df = data?.isFreeDeliveryZone ? 0 : cnt === 0 ? 0 : (data?.baseDeliveryFee ?? 50);
    if (promo && promo.is_free_delivery) df = 0;
    let d = 0;
    if (promo) d = promo.discount_type === 'percentage' ? st * (promo.discount_value / 100) : promo.discount_value;
    if (cnt === 0) df = 0;
    return { st, cnt, df, d, total: Math.max(0, st + df - d) };
  }, [items, selected, promo, data]);

  const allChecked = items.length > 0 && totals.cnt === items.length;
  const toggleAll = (checked) => setSelected(checked ? new Set(items.map((i) => i.id)) : new Set());
  const toggle = (id) => setSelected((s) => { const n = new Set(s); n.has(id) ? n.delete(id) : n.add(id); return n; });

  const updateQty = async (id, delta) => {
    const it = items.find((i) => i.id === id);
    if (!it) return;
    const q = it.qty + delta;
    if (q < 1) return;
    setBusyId(id);
    try {
      const d = await CartAPI.ajax('update', { id, qty: q });
      if (d.success) {
        if (d.qty !== q) showToast(`Only ${d.qty} unit${d.qty > 1 ? 's' : ''} available for this item.`, false, 'Stock limit reached');
        setItems((L) => L.map((i) => (i.id === id ? { ...i, qty: d.qty, line_total: i.price * d.qty } : i)));
      }
    } finally {
      setBusyId(null);
    }
  };

  const removeItem = async (id) => {
    if (!(await confirm({ title: 'Remove item?', message: 'This item will be removed from your cart.', confirmText: 'Remove', danger: true }))) return;
    const d = await CartAPI.ajax('remove', { id });
    if (d.success) {
      const left = items.filter((i) => i.id !== id);
      setItems(left);
      setSelected((s) => { const n = new Set(s); n.delete(id); return n; });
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
      showToast(`${d.promo.code} applied to your selected items.`, true, '🎟️ Coupon applied');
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
    items.filter((i) => selected.has(i.id)).forEach((i) => qs.append('sel[]', i.id));
    navigate(`/checkout?${qs}`);
  };

  if (error) return <div className="mx-auto max-w-7xl px-6 py-8"><ErrorState message={error} onRetry={load} /></div>;
  if (!data) return <Spinner label="Loading your cart..." />;

  return (
    <div className="mx-auto max-w-7xl px-6 py-8">
      <h1 className="mb-6 text-2xl font-black">Shopping Cart</h1>

      {items.length === 0 ? (
        <div className="rounded-xl border border-line-soft bg-white p-10 text-center">
          <p className="mb-3 text-4xl">🛒</p>
          <p className="font-bold">Your cart is empty</p>
          <Link to="/products" className="mt-4 inline-block rounded-xl bg-brand px-5 py-2 text-sm font-bold text-white hover:bg-brand-dark">Shop Now</Link>
        </div>
      ) : (
        <form onSubmit={checkout} className="grid gap-6 lg:grid-cols-3">
          <div className="space-y-4 lg:col-span-2">
            <div className="flex items-center gap-2 rounded-xl border border-line-soft bg-white p-4">
              <input type="checkbox" id="selectAll" checked={allChecked} onChange={(e) => toggleAll(e.target.checked)} className="h-4 w-4 accent-brand" />
              <label htmlFor="selectAll" className="cursor-pointer text-sm font-bold">Select All ({items.length} items)</label>
            </div>

            {items.map((ci) => (
              <div key={ci.id} className={`flex items-start gap-4 rounded-xl border bg-white p-4 transition-colors ${selected.has(ci.id) ? 'border-brand/30' : 'border-line-soft'}`}>
                <input type="checkbox" checked={selected.has(ci.id)} onChange={() => toggle(ci.id)} aria-label={`Select ${ci.name}`} className="mt-1 h-4 w-4 accent-brand" />
                <Link to={`/product/${ci.slug || ci.id}`} className="shrink-0">
                  <img src={imgSrc(ci)} onError={(e) => { e.currentTarget.src = FALLBACK_IMG; }} alt={ci.name} className="h-20 w-20 rounded-lg border border-line-soft bg-white object-contain p-1" />
                </Link>
                <div className="min-w-0 flex-1">
                  <Link to={`/product/${ci.slug || ci.id}`} className="text-sm font-bold hover:text-brand">{ci.name}</Link>
                  <p className="text-xs text-muted">{ci.category} · {ci.stock > 0 ? `${ci.stock} in stock` : 'Out of stock'}</p>
                  <p className="mt-1 text-sm font-black text-brand">{peso(ci.price)} each</p>
                  <div className="mt-2 flex items-center gap-3">
                    <span className={`inline-flex items-center overflow-hidden rounded-lg border border-line ${busyId === ci.id ? 'opacity-60' : ''}`}>
                      <button type="button" className="px-3 py-1.5 text-sm font-black hover:bg-mint" onClick={() => updateQty(ci.id, -1)} aria-label="Decrease">−</button>
                      <span className="px-3 py-1.5 text-sm font-bold">{ci.qty}</span>
                      <button type="button" className="px-3 py-1.5 text-sm font-black hover:bg-mint" onClick={() => updateQty(ci.id, 1)} aria-label="Increase">+</button>
                    </span>
                    <button type="button" onClick={() => removeItem(ci.id)} className="rounded-lg border border-red-200 px-3 py-1 text-xs font-bold text-red-500 hover:bg-red-50">Remove</button>
                  </div>
                </div>
                <p className="whitespace-nowrap font-black text-brand">₱{money(ci.price * ci.qty)}</p>
              </div>
            ))}

            <button type="button" onClick={clearAll} className="inline-flex rounded-xl border border-red-200 px-4 py-2 text-sm font-bold text-red-500 hover:bg-red-50">Clear Cart</button>
          </div>

          <div className="h-fit rounded-xl border border-line-soft bg-white p-5 lg:sticky lg:top-28">
            <h2 className="mb-4 text-lg font-black">Order Summary</h2>
            <div className="mb-4 space-y-2 text-sm">
              <div className="flex justify-between"><span className="text-muted">Selected Items</span><span className="font-bold">{totals.cnt}</span></div>
              <div className="flex justify-between"><span className="text-muted">Subtotal</span><span className="font-bold">{peso(totals.st)}</span></div>
              <div className="flex justify-between"><span className="text-muted">Delivery Fee</span><span className={`font-bold ${totals.df === 0 ? 'text-green-600' : ''}`}>{totals.df === 0 ? 'FREE' : peso(totals.df)}</span></div>
              {promo && (
                <div className="flex items-center justify-between">
                  <span>
                    Discount <span className="ml-1 rounded-full bg-mint px-2 py-0.5 text-[11px] font-bold text-brand">{promo.code}</span>
                    <button type="button" onClick={removeCoupon} className="ml-1 text-[11px] font-bold text-red-500 hover:underline">remove</button>
                  </span>
                  <span className="font-bold text-red-500">-{peso(totals.d)}</span>
                </div>
              )}
            </div>
            <div className="mb-4 flex justify-between border-t border-line pt-3 text-lg font-black"><span>Total</span><span className="text-brand">{peso(totals.total)}</span></div>

            <details className="mb-4">
              <summary className="cursor-pointer text-sm font-bold text-brand">Apply Coupon</summary>
              {!isLoggedIn ? (
                <p className="mt-2 text-xs text-muted">Log in to use claimed coupons.</p>
              ) : data.claimedCoupons.length === 0 ? (
                <p className="mt-2 text-xs text-muted">No claimed coupons yet — claim one on the <Link to="/" className="font-bold text-brand">home page</Link>.</p>
              ) : (
                <div className="mt-2 space-y-1">
                  {data.claimedCoupons.map((cc) => (
                    <button key={cc.code} type="button" onClick={() => applyCoupon(cc.code)} className={`flex w-full justify-between rounded-lg border px-3 py-2.5 text-xs font-bold hover:bg-mint ${promo?.code === cc.code ? 'border-brand bg-mint' : 'border-line'}`}>
                      <span>{cc.code}</span>
                      <span>{cc.is_free_delivery && !cc.discount_value ? 'FREE Delivery' : cc.discount_type === 'percentage' ? `${cc.discount_value}% Off` : `₱${cc.discount_value} Off`}</span>
                    </button>
                  ))}
                </div>
              )}
            </details>

            {isLoggedIn ? (
              <button type="submit" className="w-full rounded-xl bg-brand py-3 font-bold text-white hover:bg-brand-dark">Proceed to Checkout</button>
            ) : (
              <Link to="/login?redirect=cart" className="block w-full rounded-xl bg-brand py-3 text-center font-bold text-white hover:bg-brand-dark">Login to Checkout</Link>
            )}
            <Link to="/products" className="mt-2 block w-full rounded-xl border border-line py-2.5 text-center text-sm font-bold hover:bg-mint">Continue Shopping</Link>
          </div>
        </form>
      )}
    </div>
  );
}
