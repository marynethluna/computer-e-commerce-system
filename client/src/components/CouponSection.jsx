import { useState } from 'react';
import { Link } from 'react-router-dom';
import { api } from '../lib/api';
import { useToast } from '../context/ToastContext';
import { peso } from '../lib/format';
import { TagIcon, TruckIcon, ClockIcon } from './Icons';
import { SectionHeader } from './PageHeader';

const headline = (c) =>
  c.is_free_delivery && Number(c.discount_value) === 0
    ? { big: 'FREE', small: 'Delivery' }
    : c.discount_type === 'percentage'
      ? { big: `${Number(c.discount_value)}%`, small: 'Off' }
      : { big: peso(c.discount_value).replace('.00', ''), small: 'Off' };

const until = (d) => new Date(d).toLocaleDateString('en-PH', { month: 'short', day: 'numeric', year: 'numeric' });

/** Claimable coupons (ticket-style cards) – claimed coupons animate out (POST /api/coupons/claim). */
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
      showToast('Find it in My Account → Coupons and apply it from your cart.', true, `${c.code} claimed`);
      setLeaving((l) => ({ ...l, [c.id]: true }));
      setTimeout(() => setList((L) => L.filter((x) => x.id !== c.id)), 420);
    } catch (e) {
      showToast(e.message || 'Failed to claim coupon', false);
    } finally {
      setBusy(null);
    }
  };

  return (
    <section id="coupons" aria-labelledby="coupons-title" className="scroll-mt-36">
      <SectionHeader
        eyebrow="Member offers"
        title={<span id="coupons-title">Claimable coupons</span>}
        description="Claim a coupon, then apply it to your selected items in the cart. One coupon per order."
        link={isLoggedIn ? { to: '/account/coupons', label: 'My coupons' } : undefined}
      />
      <ul className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3">
        {list.map((c) => {
          const h = headline(c);
          const free = c.is_free_delivery;
          return (
            <li
              key={c.id}
              className={`card relative flex min-h-[176px] overflow-hidden transition-all duration-[450ms] ${leaving[c.id] ? 'translate-y-2.5 scale-[0.96] opacity-0' : ''}`}
            >
              {/* value stub */}
              <div className="relative flex w-[104px] shrink-0 flex-col items-center justify-center gap-1 bg-primary px-3 text-center text-on-primary">
                {free ? <TruckIcon className="h-5 w-5 opacity-90" /> : <TagIcon className="h-5 w-5 opacity-90" />}
                <span className="font-display text-[26px] font-bold leading-none tracking-tight">{h.big}</span>
                <span className="text-xs font-semibold uppercase tracking-wider opacity-90">{h.small}</span>
                {/* perforation notches */}
                <span aria-hidden="true" className="absolute -right-2.5 -top-2.5 h-5 w-5 rounded-full border border-line bg-canvas" />
                <span aria-hidden="true" className="absolute -bottom-2.5 -right-2.5 h-5 w-5 rounded-full border border-line bg-canvas" />
              </div>
              <div className="flex min-w-0 flex-1 flex-col border-l-2 border-dashed border-line p-4 sm:p-5">
                <div className="flex items-center justify-between gap-2">
                  <span className="rounded-md border border-dashed border-primary-soft-line bg-primary-soft px-2 py-0.5 font-mono text-xs font-semibold tracking-wider text-primary-ink">{c.code}</span>
                  {c.min_order > 0 && <span className="whitespace-nowrap text-[11px] font-medium text-muted">Min. {peso(c.min_order).replace('.00', '')}</span>}
                </div>
                <p className="mt-2.5 line-clamp-2 text-sm font-medium leading-snug text-fg">{c.description || `${h.big} ${h.small} your next order`}</p>
                <p className="mt-1.5 flex items-center gap-1.5 text-xs text-muted">
                  <ClockIcon className="h-3.5 w-3.5 shrink-0" />
                  <span className="truncate">
                    {c.claimed_validity_days ? `Use within ${c.claimed_validity_days} days of claiming` : c.expires_at ? `Valid until ${until(c.expires_at)}` : 'No expiry'}
                  </span>
                </p>
                <div className="mt-auto pt-4">
                  {isLoggedIn ? (
                    <button type="button" onClick={() => claim(c)} disabled={busy === c.id} className="btn btn-primary h-10 w-full text-sm">
                      {busy === c.id ? 'Claiming…' : 'Claim coupon'}
                    </button>
                  ) : (
                    <Link to="/login?next=%2F%23coupons" className="btn btn-secondary h-10 w-full text-sm">Log in to claim</Link>
                  )}
                </div>
              </div>
            </li>
          );
        })}
      </ul>
    </section>
  );
}
