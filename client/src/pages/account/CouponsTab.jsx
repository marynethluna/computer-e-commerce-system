import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { AccountAPI } from '../../lib/api';
import { useLoad } from '../../lib/useLoad';
import { useToast } from '../../context/ToastContext';
import { peso } from '../../lib/format';
import { Spinner, EmptyState } from '../../components/PageHeader';
import { TabHeader, ErrorBox } from './AccountLayout';
import { TagIcon, TruckIcon } from '../../components/Icons';

const TABS = [['available', 'Available'], ['used', 'Used'], ['expired', 'Expired']];
const date = (d) => (d ? new Date(d).toLocaleDateString('en-PH', { month: 'short', day: 'numeric', year: 'numeric' }) : 'No expiry');

/** Dashboard → Coupons: claimed coupons grouped by status. */
export default function CouponsTab() {
  const { showToast } = useToast();
  const [tab, setTab] = useState('available');
  const { data, error, reload } = useLoad(() => AccountAPI.coupons(), [], { live: ['promotions', 'claimed_coupons', 'orders'] });
  const counts = useMemo(() => Object.fromEntries(TABS.map(([k]) => [k, (data || []).filter((c) => c.status === k).length])), [data]);

  if (error && !data) return <ErrorBox message={error} onRetry={reload} />;
  if (!data) return <Spinner label="Loading coupons…" />;
  const shown = data.filter((c) => c.status === tab);

  const copy = async (code) => {
    try {
      await navigator.clipboard.writeText(code);
      showToast(`${code} copied. Select it in your cart before checkout.`, true);
    } catch {
      showToast(`Your code is ${code}`, true);
    }
  };

  return (
    <>
      <TabHeader title="My coupons" text="Coupons you've claimed. Apply one per order at checkout." action={<Link to="/#coupons" className="btn btn-secondary h-10 px-4 text-sm">Claim more coupons</Link>} />
      <div className="mb-5 flex gap-1 border-b border-line" role="tablist">
        {TABS.map(([k, label]) => (
          <button key={k} role="tab" aria-selected={tab === k} onClick={() => setTab(k)} className={`-mb-px border-b-2 px-4 py-2.5 text-sm font-medium ${tab === k ? 'border-primary text-primary-ink' : 'border-transparent text-muted hover:text-fg'}`}>
            {label} <span className="text-faint">({counts[k]})</span>
          </button>
        ))}
      </div>
      {shown.length === 0 ? (
        <EmptyState icon={TagIcon} title={tab === 'available' ? 'No coupons to use yet' : `No ${tab} coupons`} text={tab === 'available' ? 'Claim deals like GEAR10 and FREESHIP on the home page.' : undefined} action={tab === 'available' ? { to: '/#coupons', label: 'Browse coupons' } : undefined} />
      ) : (
        <ul className="grid grid-cols-1 gap-4 md:grid-cols-2">
          {shown.map((c) => {
            const value = c.is_free_delivery && !c.discount_value ? 'Free delivery' : c.discount_type === 'percentage' ? `${c.discount_value}% off` : `${peso(c.discount_value)} off`;
            return (
              <li key={c.id} className={`card relative flex overflow-hidden ${c.status !== 'available' ? 'opacity-70' : ''}`}>
                <div className="flex w-24 shrink-0 flex-col items-center justify-center gap-1 border-r border-dashed border-line bg-primary-soft p-3 text-center text-primary-ink">
                  {c.is_free_delivery ? <TruckIcon className="h-6 w-6" /> : <TagIcon className="h-6 w-6" />}
                  <span className="text-xs font-semibold leading-tight">{value}</span>
                </div>
                <div className="min-w-0 flex-1 p-4">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-mono text-base font-semibold tracking-wide">{c.code}</span>
                    <span className={`rounded-full px-2 py-0.5 text-[11px] font-semibold capitalize ${c.status === 'available' ? 'bg-success-soft text-success' : c.status === 'used' ? 'bg-raised text-muted' : 'bg-danger-soft text-danger'}`}>{c.status}</span>
                  </div>
                  <p className="mt-1 line-clamp-2 text-sm text-muted">{c.description || value}</p>
                  <p className="mt-2 text-xs text-faint">
                    {c.min_order > 0 ? `Min. spend ${peso(c.min_order)} · ` : ''}
                    {c.status === 'used' ? `Used ${date(c.used_at)}` : `Valid until ${date(c.expires_at)}`}
                  </p>
                  {c.status === 'available' && (
                    <div className="mt-3 flex gap-2">
                      <button type="button" onClick={() => copy(c.code)} className="btn btn-secondary h-8 px-3 text-xs">Copy code</button>
                      <Link to="/cart" className="btn btn-primary h-8 px-3 text-xs">Use in cart</Link>
                    </div>
                  )}
                </div>
              </li>
            );
          })}
        </ul>
      )}
    </>
  );
}
