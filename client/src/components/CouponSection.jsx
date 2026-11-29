import { useState } from 'react';
import { Link } from 'react-router-dom';
import { api } from '../lib/api';
import { useToast } from '../context/ToastContext';
import { peso } from '../lib/format';
import { TagIcon } from './Icons';
import { SectionHeader } from './PageHeader';

const label = (c) =>
  c.is_free_delivery && Number(c.discount_value) === 0
    ? 'Free Delivery'
    : c.discount_type === 'percentage'
      ? `${Number(c.discount_value)}% Off`
      : `${peso(c.discount_value)} Off`;

/** Claimable coupons – claimed coupons animate out and vanish (POST /api/coupons/claim). */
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
      showToast('Use it at checkout from your cart.', true, 'Coupon claimed');
      setLeaving((l) => ({ ...l, [c.id]: true }));
      setTimeout(() => setList((L) => L.filter((x) => x.id !== c.id)), 420);
    } catch (e) {
      showToast(e.message || 'Failed to claim coupon', false);
    } finally {
      setBusy(null);
    }
  };

  return (
    <section aria-labelledby="coupons-title">
      <SectionHeader eyebrow="Member offers" title={<span id="coupons-title">Claimable coupons</span>} description="Claim a coupon, then apply it to your selected items at checkout." />
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {list.map((c) => (
          <div
            key={c.id}
            className={`card relative flex flex-col overflow-hidden p-5 transition-all duration-[450ms] ${leaving[c.id] ? 'translate-y-2.5 scale-[0.96] opacity-0' : ''}`}
          >
            <span className="absolute inset-y-0 left-0 w-1 bg-primary" aria-hidden="true" />
            <div className="flex items-start justify-between gap-3">
              <div>
                <p className="inline-flex items-center gap-1.5 rounded-md border border-dashed border-primary-soft-line bg-primary-soft px-2 py-0.5 font-mono text-xs font-semibold tracking-wider text-primary-ink">
                  <TagIcon className="h-3.5 w-3.5" /> {c.code}
                </p>
                <h3 className="mt-3 text-xl font-semibold">{label(c)}</h3>
              </div>
              <span className="whitespace-nowrap text-xs text-muted">
                {c.expires_at ? `Until ${new Date(c.expires_at).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' })}` : 'No expiry'}
              </span>
            </div>
            <p className="mt-1.5 text-sm text-muted">{c.description}</p>
            {c.min_order > 0 && <p className="mt-1 text-xs text-faint">Min. purchase {peso(c.min_order)}</p>}
            <div className="mt-auto pt-5">
              {isLoggedIn ? (
                <button onClick={() => claim(c)} disabled={busy === c.id} className="btn btn-secondary w-full">
                  {busy === c.id ? 'Claiming…' : 'Claim coupon'}
                </button>
              ) : (
                <Link to="/login" className="btn btn-secondary w-full">Log in to claim</Link>
              )}
            </div>
          </div>
        ))}
      </div>
    </section>
  );
}
