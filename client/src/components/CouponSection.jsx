import { useState } from 'react';
import { Link } from 'react-router-dom';
import { api } from '../lib/api';
import { useToast } from '../context/ToastContext';
import { peso } from '../lib/format';

const label = (c) =>
  c.is_free_delivery && Number(c.discount_value) === 0
    ? 'FREE Delivery'
    : c.discount_type === 'percentage'
      ? `${Number(c.discount_value)}% Off`
      : `${peso(c.discount_value)} Off`;

/** Project A "Claimable Coupons" – claimed coupons animate out and vanish. */
export default function CouponSection({ coupons = [], isLoggedIn }) {
  const { showToast } = useToast();
  const [list, setList] = useState(coupons);
  const [leaving, setLeaving] = useState({});
  const [busy, setBusy] = useState(null);

  if (!list.length) return null;

  const claim = async (c) => {
    setBusy(c.id);
    try {
      await api.post('/coupons/claim', { promotion_id: c.id });
      showToast('Use it at checkout from your cart.', true, '🎟️ Coupon claimed!');
      setLeaving((l) => ({ ...l, [c.id]: true }));
      setTimeout(() => setList((L) => L.filter((x) => x.id !== c.id)), 420);
    } catch (e) {
      showToast(e.message || 'Failed to claim coupon', false);
    } finally {
      setBusy(null);
    }
  };

  return (
    <div className="mt-10">
      <div className="mb-4 flex items-center justify-between">
        <h2 className="text-xl font-black">🎟️ Claimable Coupons</h2>
        <p className="text-xs text-muted">Claim now — disappears after claiming</p>
      </div>
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {list.map((c) => (
          <div
            key={c.id}
            className={`rounded-2xl border border-line-soft bg-white p-5 transition-all duration-[450ms] hover:shadow-md ${leaving[c.id] ? 'translate-y-2.5 scale-[0.92] opacity-0' : ''}`}
          >
            <div className="mb-3 flex items-start justify-between">
              <div>
                <p className="text-xs font-black uppercase tracking-wider text-brand">{c.code}</p>
                <h3 className="mt-1 text-lg font-black">{label(c)}</h3>
              </div>
              <span className="rounded-full bg-mint px-2.5 py-0.5 text-[10px] font-bold text-brand">
                {c.expires_at ? new Date(c.expires_at).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' }) : 'No expiry'}
              </span>
            </div>
            <p className="mb-1 text-sm text-muted">{c.description}</p>
            {c.min_order > 0 && <p className="mb-3 text-xs text-faint">Min. purchase: {peso(c.min_order)}</p>}
            {isLoggedIn ? (
              <button
                onClick={() => claim(c)}
                disabled={busy === c.id}
                className="mt-2 flex w-full items-center justify-center gap-1.5 rounded-xl bg-brand py-2.5 text-sm font-bold text-white transition-all hover:bg-brand-dark active:scale-[0.98]"
              >
                {busy === c.id ? '⏳ Claiming...' : '🎟️ Claim Coupon'}
              </button>
            ) : (
              <Link to="/login" className="mt-2 block w-full rounded-xl bg-brand py-2.5 text-center text-sm font-bold text-white transition-colors hover:bg-brand-dark">
                🎟️ Claim Coupon
              </Link>
            )}
          </div>
        ))}
      </div>
    </div>
  );
}
