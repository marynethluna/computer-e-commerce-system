import { useState } from 'react';
import { AdminAPI } from '../../lib/api';
import { useLoad } from '../../lib/useLoad';
import { useToast } from '../../context/ToastContext';
import { Field } from '../../components/form/Fields';
import { Badge, Modal, Loading, dt, money } from '../ui';
import { PlusIcon, TrashIcon, MinusIcon } from '../../components/Icons';

/* ───────── Variation editor (product form) ───────── */

/** product.variants → editor state: shared option names + one row per variation. */
export function variantsToEditor(variants = []) {
  if (!variants.length) return { options: ['', ''], rows: [] };
  return {
    options: variants[0].attributes.map((a) => a.name),
    rows: variants.map((v) => ({ sku: v.sku, values: v.attributes.map((a) => a.value), price: String(v.price), stock: String(v.stock), is_active: v.is_active !== false, reserved: v.reserved || 0, saved: true })),
  };
}
/** editor state → API payload ([{ sku, attributes, price, stock, is_active }]). */
export function editorToVariants({ options, rows }) {
  const names = options.map((o) => o.trim()).filter(Boolean);
  return rows.map((r) => ({
    sku: r.sku.trim().toUpperCase(),
    attributes: names.map((name, i) => ({ name, value: (r.values[options.indexOf(name)] ?? r.values[i] ?? '').trim() })),
    price: Number(r.price),
    stock: r.stock === '' ? NaN : Number(r.stock),
    is_active: r.is_active,
  }));
}

const OPTION_HINTS = ['Capacity', 'Colour', 'Switch', 'Size', 'Edition', 'Memory', 'Storage', 'Brand'];

export function VariantEditor({ value, onChange, baseSku = '' }) {
  const { options, rows } = value;
  const used = options.map((o) => o.trim()).filter(Boolean);
  const setOpt = (i, v) => onChange({ ...value, options: options.map((o, j) => (j === i ? v : o)) });
  const addOpt = () => options.length < 5 && onChange({ options: [...options, ''], rows: rows.map((r) => ({ ...r, values: [...r.values, ''] })) });
  const delOpt = (i) => onChange({ options: options.filter((_, j) => j !== i), rows: rows.map((r) => ({ ...r, values: r.values.filter((_, j) => j !== i) })) });
  const setRow = (i, patch) => onChange({ ...value, rows: rows.map((r, j) => (j === i ? { ...r, ...patch } : r)) });
  const addRow = () => {
    const last = rows.at(-1);
    onChange({ ...value, rows: [...rows, { sku: baseSku ? `${baseSku}-${rows.length + 1}` : '', values: options.map(() => ''), price: last?.price || '', stock: '0', is_active: true, reserved: 0, saved: false }] });
  };
  const delRow = (i) => onChange({ ...value, rows: rows.filter((_, j) => j !== i) });

  return (
    <div className="space-y-4">
      <div>
        <p className="mb-1.5 text-sm font-medium">Option names <span className="text-danger">*</span></p>
        <div className="flex flex-wrap items-center gap-2">
          {options.map((o, i) => (
            <span key={i} className="flex items-center gap-1">
              <input aria-label={`Option ${i + 1} name`} className="field h-9 w-36 py-1.5 text-sm" maxLength={30} placeholder={OPTION_HINTS[i] || 'Option'} value={o} onChange={(e) => setOpt(i, e.target.value)} list="pv-option-names" />
              {options.length > 1 && <button type="button" onClick={() => delOpt(i)} className="rounded p-1 text-muted hover:text-danger" aria-label={`Remove option ${o || i + 1}`}><MinusIcon className="h-3.5 w-3.5" /></button>}
            </span>
          ))}
          {options.length < 5 && <button type="button" onClick={addOpt} className="text-xs font-medium text-primary-ink hover:underline">+ Add option</button>}
          <datalist id="pv-option-names">{OPTION_HINTS.map((h) => <option key={h} value={h} />)}</datalist>
        </div>
        <p className="mt-1 text-xs text-muted">Every variation uses the same options, e.g. Capacity + Colour. Customers must choose one before adding to cart.</p>
      </div>
      <div className="overflow-x-auto rounded-xl border border-line">
        <table className="w-full min-w-[640px] text-left text-sm">
          <thead className="bg-subtle text-[11px] uppercase tracking-wider text-muted">
            <tr>
              <th className="px-2 py-2 font-semibold">SKU</th>
              {options.map((o, i) => <th key={i} className="px-2 py-2 font-semibold">{o || `Option ${i + 1}`}</th>)}
              <th className="px-2 py-2 font-semibold">Price ₱</th>
              <th className="px-2 py-2 font-semibold" title="Units available to sell (reserved units are not included)">Available</th>
              <th className="px-2 py-2 text-right font-semibold" title="Held by orders waiting for payment / confirmation">Reserved</th>
              <th className="px-2 py-2 text-center font-semibold">Active</th>
              <th className="px-2 py-2" />
            </tr>
          </thead>
          <tbody className="divide-y divide-line">
            {rows.map((r, i) => (
              <tr key={i} className={r.is_active ? '' : 'bg-subtle/60'}>
                <td className="px-2 py-1.5"><input aria-label={`Variation ${i + 1} SKU`} className="field h-8 px-2.5 py-1 w-40 font-mono text-xs uppercase" maxLength={40} value={r.sku} onChange={(e) => setRow(i, { sku: e.target.value.toUpperCase().replace(/[^A-Z0-9-]/g, '') })} placeholder="HX-RAM-32-BK" /></td>
                {options.map((o, j) => (
                  <td key={j} className="px-2 py-1.5"><input aria-label={`Variation ${i + 1} ${o || `option ${j + 1}`}`} className="field h-8 w-32 px-2.5 py-1 text-xs" maxLength={60} value={r.values[j] ?? ''} onChange={(e) => setRow(i, { values: options.map((_, k) => (k === j ? e.target.value : r.values[k] ?? '')) })} /></td>
                ))}
                <td className="px-2 py-1.5"><input aria-label={`Variation ${i + 1} price`} type="number" min="1" step="0.01" className="field h-8 px-2.5 py-1 w-24 text-xs" value={r.price} onChange={(e) => setRow(i, { price: e.target.value })} /></td>
                <td className="px-2 py-1.5"><input aria-label={`Variation ${i + 1} available stock`} type="number" min="0" step="1" className="field h-8 px-2.5 py-1 w-20 text-xs" value={r.stock} onChange={(e) => setRow(i, { stock: e.target.value })} /></td>
                <td className="px-2 py-1.5 text-right text-xs">{r.reserved > 0 ? <Badge tone="warning">{r.reserved}</Badge> : <span className="text-faint">0</span>}</td>
                <td className="px-2 py-1.5 text-center"><input type="checkbox" aria-label={`Variation ${i + 1} active`} checked={r.is_active} onChange={(e) => setRow(i, { is_active: e.target.checked })} className="h-4 w-4 accent-[var(--hx-primary)]" /></td>
                <td className="px-2 py-1.5 text-right">
                  <button type="button" onClick={() => delRow(i)} disabled={r.reserved > 0} title={r.reserved > 0 ? 'Reserved by open orders – deactivate instead' : 'Remove variation'} className="rounded p-1.5 text-danger hover:bg-danger-soft disabled:cursor-not-allowed disabled:opacity-30" aria-label={`Remove variation ${r.sku || i + 1}`}><TrashIcon className="h-3.5 w-3.5" /></button>
                </td>
              </tr>
            ))}
            {!rows.length && <tr><td colSpan={options.length + 6} className="px-3 py-6 text-center text-xs text-muted">No variations yet – add the first one.</td></tr>}
          </tbody>
        </table>
      </div>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <button type="button" onClick={addRow} disabled={!used.length || rows.length >= 50} className="btn btn-secondary h-9 px-3 text-xs"><PlusIcon className="h-3.5 w-3.5" /> Add variation</button>
        <p className="text-xs text-muted">Product price = lowest active variation · total stock = sum of variations.</p>
      </div>
    </div>
  );
}

/* ───────── Stock & ledger modal ───────── */

const MOVE = {
  reserve: ['Reserved', 'warning'],
  release: ['Released', 'primary'],
  deduct: ['Deducted', 'warning'],
  return_restock: ['Return restock', 'success'],
  adjustment: ['Adjustment', 'neutral'],
  initial: ['Opening stock', 'neutral'],
};

export function StockModal({ product, onClose, onChanged }) {
  const { showToast } = useToast();
  const { data, error, reload } = useLoad(() => AdminAPI.stockHistory(product.id), [product.id], { admin: true });
  const [form, setForm] = useState({ sku: '', dir: 'add', qty: '', note: '' });
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);
  const [filter, setFilter] = useState('');
  const hasVariants = data?.product.variants.length > 0;

  const submit = async (e) => {
    e.preventDefault();
    const n = Number(form.qty);
    if (hasVariants && !form.sku) return setErr('Choose the variation to adjust.');
    if (!Number.isInteger(n) || n <= 0) return setErr('Enter a whole number of units.');
    if (form.note.trim().length < 3) return setErr('Add a short note, e.g. “Supplier delivery DR-1043” or “Damaged unit”.');
    setBusy(true);
    setErr('');
    try {
      const d = await AdminAPI.adjustStock(product.id, { sku: form.sku, quantity: form.dir === 'add' ? n : -n, note: form.note.trim() });
      showToast(d.message, true, 'Stock updated');
      setForm((f) => ({ ...f, qty: '', note: '' }));
      reload();
      onChanged?.();
    } catch (e2) {
      setErr(e2.message);
    } finally {
      setBusy(false);
    }
  };

  const rows = data ? (filter ? data.movements.filter((m) => (m.sku || '') === filter) : data.movements) : [];
  return (
    <Modal open onClose={onClose} size="max-w-4xl" title={`Stock · ${product.name}`} footer={<button type="button" onClick={onClose} className="btn btn-secondary h-10 px-4 text-sm">Close</button>}>
      {error && !data ? <p className="text-sm text-danger">{error}</p> : !data ? <Loading /> : (
        <div className="space-y-6">
          <section>
            <h3 className="mb-2 text-sm font-semibold">Available vs reserved</h3>
            <div className="overflow-x-auto rounded-xl border border-line">
              <table className="w-full text-left text-sm">
                <thead className="bg-subtle text-[11px] uppercase tracking-wider text-muted">
                  <tr><th className="px-3 py-2">{hasVariants ? 'Variation' : 'Product'}</th><th className="px-3 py-2 text-right">Available</th><th className="px-3 py-2 text-right">Reserved</th><th className="px-3 py-2 text-right">On hand</th></tr>
                </thead>
                <tbody className="divide-y divide-line">
                  {(hasVariants ? data.product.variants : [{ sku: '', label: 'All units', stock: data.product.stock, is_active: true }]).map((v) => {
                    const res = v.sku ? data.reserved.bySku?.[v.sku] || 0 : data.reserved.total;
                    return (
                      <tr key={v.sku || 'p'} className={v.is_active ? '' : 'text-muted'}>
                        <td className="px-3 py-2">{v.label}{v.sku && <span className="ml-2 font-mono text-xs text-muted">{v.sku}</span>}{!v.is_active && <span className="ml-2"><Badge tone="neutral">Inactive</Badge></span>}</td>
                        <td className="px-3 py-2 text-right font-semibold">{v.stock}</td>
                        <td className="px-3 py-2 text-right">{res ? <Badge tone="warning">{res}</Badge> : <span className="text-faint">0</span>}</td>
                        <td className="px-3 py-2 text-right text-muted">{v.stock + res}</td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
            <p className="mt-1.5 text-xs text-muted"><b>Available</b> can be sold now · <b>Reserved</b> is held by orders awaiting payment or confirmation and is released automatically if they expire or are cancelled · <b>On hand</b> = physical units in the store.</p>
          </section>

          <form onSubmit={submit} noValidate className="rounded-xl border border-line bg-subtle p-4">
            <h3 className="mb-3 text-sm font-semibold">Adjust stock</h3>
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-[1.4fr_auto_100px_2fr_auto] sm:items-end">
              {hasVariants ? (
                <Field label="Variation" htmlFor="sa-sku">
                  <select id="sa-sku" className="field h-10 cursor-pointer text-sm" value={form.sku} onChange={(e) => setForm({ ...form, sku: e.target.value })}>
                    <option value="">Choose…</option>
                    {data.product.variants.map((v) => <option key={v.sku} value={v.sku}>{v.label} ({v.stock})</option>)}
                  </select>
                </Field>
              ) : <div className="hidden sm:block" />}
              <div className="flex h-10 overflow-hidden rounded-lg border border-line" role="radiogroup" aria-label="Direction">
                {[['add', 'Receive +'], ['remove', 'Write off −']].map(([k, l]) => (
                  <button key={k} type="button" role="radio" aria-checked={form.dir === k} onClick={() => setForm({ ...form, dir: k })} className={`px-3 text-xs font-semibold ${form.dir === k ? (k === 'add' ? 'bg-success text-on-primary' : 'bg-danger text-on-primary') : 'bg-surface text-muted hover:text-fg'}`}>{l}</button>
                ))}
              </div>
              <Field label="Units" htmlFor="sa-qty">
                <input id="sa-qty" type="number" min="1" step="1" className="field h-10 text-sm" value={form.qty} onChange={(e) => setForm({ ...form, qty: e.target.value })} />
              </Field>
              <Field label="Reason / reference" htmlFor="sa-note">
                <input id="sa-note" className="field h-10 text-sm" maxLength={200} placeholder={form.dir === 'add' ? 'Supplier delivery DR-1043' : 'Damaged in storage'} value={form.note} onChange={(e) => setForm({ ...form, note: e.target.value })} />
              </Field>
              <button disabled={busy} className="btn btn-primary h-10 px-4 text-sm">{busy ? 'Saving…' : 'Apply'}</button>
            </div>
            {err && <p role="alert" className="mt-2 text-sm text-danger">{err}</p>}
          </form>

          <section>
            <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
              <h3 className="text-sm font-semibold">Stock movement ledger</h3>
              {hasVariants && (
                <select aria-label="Filter by variation" className="field h-8 px-2.5 py-1 w-auto cursor-pointer text-xs" value={filter} onChange={(e) => setFilter(e.target.value)}>
                  <option value="">All variations</option>
                  {data.product.variants.map((v) => <option key={v.sku} value={v.sku}>{v.label}</option>)}
                </select>
              )}
            </div>
            <div className="max-h-80 overflow-auto rounded-xl border border-line">
              <table className="w-full min-w-[640px] text-left text-xs">
                <thead className="sticky top-0 bg-subtle text-[11px] uppercase tracking-wider text-muted">
                  <tr><th className="px-3 py-2">When</th><th className="px-3 py-2">Type</th>{hasVariants && <th className="px-3 py-2">Variation</th>}<th className="px-3 py-2 text-right">Qty</th><th className="px-3 py-2 text-right">Balance</th><th className="px-3 py-2">Order / note</th><th className="px-3 py-2">By</th></tr>
                </thead>
                <tbody className="divide-y divide-line">
                  {rows.map((m) => (
                    <tr key={m.id}>
                      <td className="whitespace-nowrap px-3 py-2 text-muted">{dt(m.at)}</td>
                      <td className="px-3 py-2"><Badge tone={MOVE[m.type]?.[1]}>{MOVE[m.type]?.[0] || m.type}</Badge></td>
                      {hasVariants && <td className="px-3 py-2">{m.variation || m.sku || '—'}</td>}
                      <td className={`px-3 py-2 text-right font-semibold ${m.quantity > 0 ? 'text-success' : m.quantity < 0 ? 'text-danger' : ''}`}>{m.quantity > 0 ? `+${m.quantity}` : m.quantity}</td>
                      <td className="px-3 py-2 text-right">{m.balance_after ?? '—'}</td>
                      <td className="px-3 py-2">{m.order_number && <span className="mr-1.5 font-mono">{m.order_number}</span>}<span className="text-muted">{m.note}</span></td>
                      <td className="whitespace-nowrap px-3 py-2 text-muted">{m.actor_name || (m.actor_type === 'system' ? 'System' : m.actor_type)}</td>
                    </tr>
                  ))}
                  {!rows.length && <tr><td colSpan={7} className="px-3 py-8 text-center text-muted">No stock movements yet.</td></tr>}
                </tbody>
              </table>
            </div>
            <p className="mt-1.5 text-xs text-muted">Every change is written in the same database transaction as the stock update · latest 300 shown.</p>
          </section>
        </div>
      )}
    </Modal>
  );
}

/** "₱1,795" or "₱4,490 – ₱4,990" */
export const priceText = (p) => (p.has_variants && p.price_min !== p.price_max ? `${money(p.price_min)} – ${money(p.price_max)}` : money(p.price));
