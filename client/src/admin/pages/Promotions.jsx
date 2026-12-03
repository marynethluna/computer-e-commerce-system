import { useState } from 'react';
import { AdminAPI } from '../../lib/api';
import { useLoad } from '../../lib/useLoad';
import { useToast } from '../../context/ToastContext';
import { useConfirm } from '../../context/ConfirmContext';
import { Field } from '../../components/form/Fields';
import { PageTitle, Table, td, Badge, Modal, Toggle, Loading, money, dt } from '../ui';
import { PlusIcon, EditIcon, TrashIcon, TruckIcon } from '../../components/Icons';

const EMPTY = { code: '', description: '', discount_type: 'percentage', discount_value: '', min_order: '', is_free_delivery: false, claimed_validity_days: '', expires_at: '', max_uses: '', is_active: true };
const toDateInput = (d) => (d ? new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Manila' }).format(new Date(d)) : '');

const describe = (p) => {
  const parts = [];
  if (p.discount_value > 0) parts.push(p.discount_type === 'percentage' ? `${p.discount_value}% off` : `${money(p.discount_value)} off`);
  if (p.is_free_delivery) parts.push('Free delivery');
  return parts.join(' + ');
};

/** Promo codes: Percentage / Fixed, Free Delivery, Claimed Validity (days), Global Expiry. */
export default function Promotions() {
  const { showToast } = useToast();
  const confirm = useConfirm();
  const { data, error, reload } = useLoad(() => AdminAPI.promotions(), [], { admin: true, live: ['promotions', 'claimed_coupons', 'orders'] });
  const [editing, setEditing] = useState(null);

  const remove = async (p) => {
    if (!(await confirm({ title: `Delete ${p.code}?`, message: `Unused claimed copies (${p.claimed - p.used}) will be removed from customers' wallets. Orders that used it are unaffected.`, confirmText: 'Delete', danger: true }))) return;
    try {
      const d = await AdminAPI.deletePromotion(p.id);
      showToast(d.message, true);
      reload();
    } catch (e) {
      showToast(e.message, false);
    }
  };
  const now = Date.now();

  return (
    <>
      <PageTitle title="Promo codes" text="Claimable coupons shown on the home page. Customers claim them, then apply one per order." actions={<button type="button" onClick={() => setEditing('new')} className="btn btn-primary h-10 px-4 text-sm"><PlusIcon className="h-4 w-4" /> New promo</button>} />
      {error && !data ? <p className="card p-8 text-center text-sm text-danger">{error}</p> : !data ? <Loading /> : (
        <Table head={['Code', 'Offer', { label: 'Min. order', className: 'text-right' }, 'Validity', { label: 'Usage', className: 'text-right' }, 'Status', '']} empty={data.length === 0 && 'No promo codes yet.'}>
          {data.map((p) => {
            const expired = p.expires_at && new Date(p.expires_at).getTime() < now;
            return (
              <tr key={p.id}>
                <td className={td}><span className="rounded-md border border-dashed border-primary-soft-line bg-primary-soft px-2 py-0.5 font-mono text-xs font-semibold text-primary-ink">{p.code}</span><p className="mt-1 max-w-[190px] truncate text-xs text-muted">{p.description}</p></td>
                <td className={`${td} whitespace-nowrap font-medium`}>{p.is_free_delivery && <TruckIcon className="mr-1 inline h-4 w-4 text-primary" />}{describe(p)}</td>
                <td className={`${td} text-right`}>{p.min_order ? money(p.min_order) : '—'}</td>
                <td className={`${td} whitespace-nowrap`}>
                  <p>{p.expires_at ? `Ends ${dt(p.expires_at, false)}` : 'No end date'}</p>
                  <p className="text-xs text-muted">{p.claimed_validity_days ? `Use within ${p.claimed_validity_days} days of claiming` : p.expires_at ? 'Usable until the end date' : 'Usable anytime once claimed'}</p>
                </td>
                <td className={`${td} whitespace-nowrap text-right`}>
                  <UsageCell p={p} />
                </td>
                <td className={td}>{expired ? <Badge tone="danger">Expired</Badge> : !p.is_active && p.auto_inactive ? <span title="Switched off automatically – every use was redeemed"><Badge status="inactive">Inactive · fully redeemed</Badge></span> : !p.is_active ? <Badge status="inactive">Paused</Badge> : p.max_uses && p.used_count >= p.max_uses ? <Badge tone="warning">Fully redeemed</Badge> : p.max_uses && p.held >= p.max_uses ? <Badge tone="warning">Fully claimed</Badge> : <Badge status="yes">Active</Badge>}</td>
                <td className={`${td} text-right`}>
                  <div className="flex justify-end gap-1">
                    <button type="button" onClick={() => setEditing(p)} className="rounded-lg p-2 text-muted hover:bg-raised hover:text-fg" aria-label={`Edit ${p.code}`}><EditIcon className="h-4 w-4" /></button>
                    <button type="button" onClick={() => remove(p)} className="rounded-lg p-2 text-danger hover:bg-danger-soft" aria-label={`Delete ${p.code}`}><TrashIcon className="h-4 w-4" /></button>
                  </div>
                </td>
              </tr>
            );
          })}
        </Table>
      )}
      {editing && <PromoForm promo={editing === 'new' ? null : editing} onClose={() => setEditing(null)} onSaved={() => { setEditing(null); reload(); }} />}
    </>
  );
}

/**
 * Usage column: how many customers claimed the code, how many orders used it, and what is left of the Max uses
 * limit. "Left" = slots nobody holds yet (a claimed-but-unused coupon keeps its slot until it is used or expires).
 */
function UsageCell({ p }) {
  const max = Number(p.max_uses) || 0;
  const left = Math.max(0, max - (p.held || 0));
  const waiting = Math.max(0, (p.held || 0) - (p.used || 0));
  const limit = !max
    ? 'No usage limit'
    : left > 0
      ? `${left} of ${max} still claimable`
      : waiting > 0
        ? `Limit of ${max} reached · ${waiting} claimed, not used yet`
        : `Limit of ${max} reached · all used`;
  return (
    <>
      <p className="text-sm"><span className="font-semibold">{p.claimed}</span> <span className="text-muted">claimed</span> · <span className="font-semibold">{p.used}</span> <span className="text-muted">used</span></p>
      {max > 0 && (
        <div className="ml-auto mt-1.5 h-1.5 w-28 overflow-hidden rounded-full bg-subtle" title={`${p.used} of ${max} uses redeemed`} aria-hidden="true">
          <span className="block h-full rounded-full bg-primary" style={{ width: `${Math.min(100, ((p.used || 0) / max) * 100)}%` }} />
        </div>
      )}
      <p className="mt-1 text-xs text-muted">{limit}</p>
    </>
  );
}

function PromoForm({ promo, onClose, onSaved }) {
  const { showToast } = useToast();
  // An automatically switched-off code (fully redeemed) opens with Active on: saving with more Max uses reopens it
  const [f, setF] = useState(promo ? { ...EMPTY, ...promo, is_active: promo.is_active || Boolean(promo.auto_inactive), discount_value: promo.discount_value || '', min_order: promo.min_order || '', claimed_validity_days: promo.claimed_validity_days ?? '', max_uses: promo.max_uses ?? '', expires_at: toDateInput(promo.expires_at) } : EMPTY);
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);
  const set = (k) => (e) => setF((x) => ({ ...x, [k]: e.target.value }));

  const save = async () => {
    if (!/^[A-Z0-9_-]{3,20}$/.test(f.code)) return setErr('Code must be 3–20 letters/numbers (no spaces).');
    if (!f.is_free_delivery && !(Number(f.discount_value) > 0)) return setErr('Enter a discount value, or enable Free Delivery.');
    if (f.discount_type === 'percentage' && Number(f.discount_value) > 100) return setErr('Percentage cannot exceed 100%.');
    setBusy(true);
    setErr('');
    try {
      const body = { ...f, discount_value: Number(f.discount_value) || 0, min_order: Number(f.min_order) || 0 };
      const d = promo ? await AdminAPI.updatePromotion(promo.id, body) : await AdminAPI.createPromotion(body);
      showToast(d.message, true);
      onSaved();
    } catch (e) {
      setErr(e.message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <Modal open onClose={onClose} size="max-w-2xl" title={promo ? `Edit ${promo.code}` : 'New promo code'}
      footer={<><button type="button" onClick={onClose} className="btn btn-secondary h-10 px-4 text-sm">Cancel</button><button type="button" onClick={save} disabled={busy} className="btn btn-primary h-10 px-5 text-sm">{busy ? 'Saving…' : 'Save promo'}</button></>}>
      <div className="space-y-4">
        {err && <p role="alert" className="rounded-lg border border-danger-line bg-danger-soft px-3 py-2 text-sm text-danger">{err}</p>}
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <Field label="Code" htmlFor="pr-code" help="Customers see this code, e.g. GPU1500" required>
            <input id="pr-code" className="field font-mono uppercase" maxLength={20} placeholder="GEAR10" value={f.code} onChange={(e) => setF((x) => ({ ...x, code: e.target.value.toUpperCase().replace(/\s/g, '') }))} />
          </Field>
          <Field label="Description" htmlFor="pr-desc">
            <input id="pr-desc" className="field" maxLength={200} placeholder="10% off peripherals and components" value={f.description} onChange={set('description')} />
          </Field>
        </div>
        <fieldset>
          <legend className="mb-1.5 text-sm font-medium">Discount type</legend>
          <div className="grid grid-cols-2 gap-2">
            {[['percentage', 'Percentage (%)'], ['fixed', 'Fixed amount (₱)']].map(([v, l]) => (
              <label key={v} className={`cursor-pointer rounded-xl border px-4 py-3 text-sm font-medium ${f.discount_type === v ? 'border-primary bg-primary-soft text-primary-ink' : 'border-line hover:bg-raised'}`}>
                <input type="radio" name="dtype" value={v} checked={f.discount_type === v} onChange={set('discount_type')} className="sr-only" />{l}
              </label>
            ))}
          </div>
        </fieldset>
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <Field label={f.discount_type === 'percentage' ? 'Discount (%)' : 'Discount (₱)'} htmlFor="pr-val" help={f.is_free_delivery ? 'Optional when Free Delivery is on' : undefined}>
            <input id="pr-val" type="number" min="0" max={f.discount_type === 'percentage' ? 100 : undefined} className="field" placeholder={f.discount_type === 'percentage' ? '10' : '500'} value={f.discount_value} onChange={set('discount_value')} />
          </Field>
          <Field label="Minimum order (₱)" htmlFor="pr-min">
            <input id="pr-min" type="number" min="0" className="field" placeholder="0" value={f.min_order} onChange={set('min_order')} />
          </Field>
          <Field label="Claimed validity (days)" htmlFor="pr-days" help="Each customer must use it within N days of claiming. Leave blank to use the global expiry.">
            <input id="pr-days" type="number" min="1" max="365" className="field" placeholder="e.g. 7" value={f.claimed_validity_days} onChange={set('claimed_validity_days')} />
          </Field>
          <Field label="Global expiry date" htmlFor="pr-exp" help="Last day anyone can claim or use it (PH time).">
            <input id="pr-exp" type="date" className="field" value={f.expires_at} onChange={set('expires_at')} />
          </Field>
          <Field label="Max uses (optional)" htmlFor="pr-max" help="Total orders that can use this code, across all customers. Each customer can still use it only once. Blank = unlimited.">
            <input id="pr-max" type="number" min="1" className="field" placeholder="Unlimited" value={f.max_uses} onChange={set('max_uses')} />
          </Field>
        </div>
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <Toggle label="Free delivery" hint="Waives the ₱50 delivery fee" checked={f.is_free_delivery} onChange={(v) => setF((x) => ({ ...x, is_free_delivery: v }))} />
          <Toggle label="Active" hint={promo?.auto_inactive ? 'Switched off automatically – all uses redeemed. Raise Max uses to reopen it.' : 'Visible and claimable · turns off by itself once Max uses are all redeemed'} checked={f.is_active} onChange={(v) => setF((x) => ({ ...x, is_active: v }))} />
        </div>
      </div>
    </Modal>
  );
}
