import { useMemo, useState } from 'react';
import { AdminAPI } from '../../lib/api';
import { useLoad } from '../../lib/useLoad';
import { useToast } from '../../context/ToastContext';
import { Field } from '../../components/form/Fields';
import { Badge, Modal, Loading, dt, money } from '../ui';
import { imgSrc } from '../../lib/format';

/** Date → 'YYYY-MM-DD' in store time (Manila), for <input type="date">. */
export const ymd = (d) => (d ? new Date(d).toLocaleDateString('en-CA', { timeZone: 'Asia/Manila' }) : '');
export const todayYmd = () => ymd(new Date());

/* ───────── Stock popup: levels, write-offs, history ───────── */

const MOVE = {
  reserve: ['Reserved', 'warning'],
  release: ['Released', 'primary'],
  deduct: ['Deducted', 'warning'],
  return_restock: ['Return restock', 'success'],
  adjustment: ['Adjustment', 'neutral'],
  initial: ['Opening stock', 'neutral'],
  restock: ['Restock', 'success'],
};

export function StockModal({ product, onClose, onChanged, onRestock }) {
  const { showToast } = useToast();
  const { data, error, reload } = useLoad(() => AdminAPI.stockHistory(product.id), [product.id], { admin: true, live: ['stock_movements', 'products', 'restocks'] });
  const [form, setForm] = useState({ qty: '', note: '' });
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);

  const submit = async (e) => {
    e.preventDefault();
    const n = Number(form.qty);
    if (!Number.isInteger(n) || n <= 0) return setErr('Enter a whole number of units.');
    if (n > data.product.stock) return setErr(`Only ${data.product.stock} unit(s) are available to write off.`);
    if (form.note.trim().length < 3) return setErr('Add a short reason, e.g. “Damaged in storage”.');
    setBusy(true);
    setErr('');
    try {
      const d = await AdminAPI.adjustStock(product.id, { quantity: -n, note: form.note.trim() });
      showToast(d.message, true, 'Stock written off');
      setForm((f) => ({ ...f, qty: '', note: '' }));
      reload();
      onChanged?.();
    } catch (e2) {
      setErr(e2.message);
    } finally {
      setBusy(false);
    }
  };

  const rows = data ? data.movements : [];
  return (
    <Modal open onClose={onClose} size="max-w-4xl" title={`Stock · ${product.name}`} footer={<button type="button" onClick={onClose} className="btn btn-secondary h-10 px-4 text-sm">Close</button>}>
      {error && !data ? <p className="text-sm text-danger">{error}</p> : !data ? <Loading /> : (
        <div className="space-y-6">
          <section>
            <div className="grid grid-cols-3 gap-3">
              {[['Available', data.product.stock, 'can be sold now', ''], ['Reserved', data.reserved || 0, 'held by unconfirmed orders', 'text-warning'], ['On hand', data.product.stock + (data.reserved || 0), 'physical units in the store', 'text-muted']].map(([k, v, h, c]) => (
                <div key={k} className="rounded-xl border border-line p-3">
                  <p className="text-xs text-muted">{k}</p>
                  <p className={`font-display text-xl font-semibold tabular-nums ${c}`}>{v}</p>
                  <p className="text-[11px] text-faint">{h}</p>
                </div>
              ))}
            </div>
          </section>

          <form onSubmit={submit} noValidate className="rounded-xl border border-line bg-subtle p-4">
            <div className="mb-3 flex flex-wrap items-baseline justify-between gap-2">
              <h3 className="text-sm font-semibold">Write off stock</h3>
              {onRestock && <button type="button" onClick={onRestock} className="text-xs font-medium text-primary-ink hover:underline">Adding new units? Restock instead</button>}
            </div>
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-[100px_2fr_auto] sm:items-end">
              <Field label="Units" htmlFor="sa-qty">
                <input id="sa-qty" type="number" min="1" max={data.product.stock} step="1" className="field h-10 text-sm" value={form.qty} onChange={(e) => setForm({ ...form, qty: e.target.value })} />
              </Field>
              <Field label="Reason" htmlFor="sa-note">
                <input id="sa-note" className="field h-10 text-sm" maxLength={200} placeholder="Damaged in storage · missing after stock count" value={form.note} onChange={(e) => setForm({ ...form, note: e.target.value })} />
              </Field>
              <button disabled={busy || data.product.stock === 0} className="btn btn-danger h-10 px-4 text-sm">{busy ? 'Saving…' : 'Write off'}</button>
            </div>
            <p className="mt-2 text-xs text-muted">For damaged, lost or missing units. It lowers the available stock and is recorded in the history below with your name.</p>
            {err && <p role="alert" className="mt-2 text-sm text-danger">{err}</p>}
          </form>

          <section>
            <h3 className="mb-2 text-sm font-semibold">Stock history</h3>
            <div className="max-h-80 overflow-auto rounded-xl border border-line">
              <table className="w-full min-w-[640px] text-left text-xs">
                <thead className="sticky top-0 bg-subtle text-[11px] uppercase tracking-wider text-muted">
                  <tr><th className="px-3 py-2">When</th><th className="px-3 py-2">Type</th><th className="px-3 py-2 text-right">Qty</th><th className="px-3 py-2 text-right">Balance</th><th className="px-3 py-2">Order / note</th><th className="px-3 py-2">By</th></tr>
                </thead>
                <tbody className="divide-y divide-line">
                  {rows.map((m) => (
                    <tr key={m.id}>
                      <td className="whitespace-nowrap px-3 py-2 text-muted">{dt(m.at)}</td>
                      <td className="px-3 py-2">{m.type === 'adjustment' && m.quantity < 0 ? <Badge tone="danger">Write-off</Badge> : <Badge tone={MOVE[m.type]?.[1]}>{MOVE[m.type]?.[0] || m.type}</Badge>}</td>
                      <td className={`px-3 py-2 text-right font-semibold ${m.quantity > 0 ? 'text-success' : m.quantity < 0 ? 'text-danger' : ''}`}>{m.quantity > 0 ? `+${m.quantity}` : m.quantity}</td>
                      <td className="px-3 py-2 text-right">{m.balance_after ?? '—'}</td>
                      <td className="px-3 py-2">{m.order_number && <span className="mr-1.5 font-mono">{m.order_number}</span>}<span className="text-muted">{m.note}</span></td>
                      <td className="whitespace-nowrap px-3 py-2 text-muted">{m.actor_name || (m.actor_type === 'system' ? 'System' : m.actor_type)}</td>
                    </tr>
                  ))}
                  {!rows.length && <tr><td colSpan={6} className="px-3 py-8 text-center text-muted">No stock movements yet.</td></tr>}
                </tbody>
              </table>
            </div>
            <p className="mt-1.5 text-xs text-muted">Every change is written in the same database transaction as the stock update · latest 300 shown.</p>
          </section>

          <RestockAlerts productId={product.id} refreshKey={data.movements.length} />
        </div>
      )}
    </Modal>
  );
}

/* ───────── Restock: click Restock on a product → confirm the quantity → units added immediately ───────── */

const newKey = () => (globalThis.crypto?.randomUUID?.() || `${Date.now()}-${Math.random().toString(36).slice(2)}`).replace(/[^A-Za-z0-9-]/g, '');

export function RestockModal({ product, onClose, onDone }) {
  const { showToast } = useToast();
  const { data } = useLoad(() => AdminAPI.restockMonitor({ level: 'all', product_id: product.id }), [product.id], { admin: true, live: ['restocks', 'products', 'orders'] });
  const info = data?.rows?.[0]; // sold in 30 days + suggested quantity
  const [qty, setQty] = useState(null); // null = not touched yet → show the suggestion
  const [note, setNote] = useState('');
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);
  const key = useMemo(newKey, []); // one key per confirmation – a double click never adds twice
  const shown = qty ?? (info ? String(Math.max(info.suggested || 0, 1)) : '');
  const n = Number(shown);
  const valid = shown !== '' && Number.isInteger(n) && n >= 1 && n <= 10000;
  const stock = info?.stock ?? product.stock;

  const confirm = async (e) => {
    e?.preventDefault();
    if (!valid) return setErr('Enter a quantity from 1 to 10,000.');
    setBusy(true);
    setErr('');
    try {
      const d = await AdminAPI.quickRestock({ product_id: product.id, qty: n, note: note.trim(), key });
      showToast(d.message, true, 'Restocked');
      onDone();
    } catch (e2) {
      setErr(e2.message);
      setBusy(false);
    }
  };

  return (
    <Modal
      open
      onClose={busy ? () => {} : onClose}
      title="Restock"
      footer={<><button type="button" onClick={onClose} disabled={busy} className="btn btn-secondary h-10 px-4 text-sm">Cancel</button><button type="button" onClick={confirm} disabled={busy || !valid} className="btn btn-primary h-10 px-5 text-sm">{busy ? 'Adding…' : valid ? `Confirm – add ${n} unit${n === 1 ? '' : 's'}` : 'Confirm'}</button></>}
    >
      <form onSubmit={confirm} noValidate className="space-y-4 text-sm">
        <div className="flex items-center gap-3">
          <span className="media-thumb h-14 w-14 shrink-0 p-1"><img src={imgSrc(product)} alt="" /></span>
          <div className="min-w-0">
            <p className="font-medium">{product.name}</p>
            <p className="text-xs text-muted">In stock now: <b className={stock <= 0 ? 'text-danger' : 'text-fg'}>{stock}</b>{product.reserved > 0 ? ` (+${product.reserved} reserved)` : ''}{info?.sold30 ? ` · ${info.sold30} sold in the last 30 days` : ''}</p>
          </div>
        </div>
        <label className="block">
          <span className="mb-1 block font-medium">Quantity to add</span>
          <input type="number" min="1" max="10000" step="1" inputMode="numeric" autoFocus className="field text-base tabular-nums" value={shown} placeholder="e.g. 10" onChange={(e) => setQty(e.target.value.replace(/[^\d]/g, '').slice(0, 5))} aria-label="Quantity to add" />
          {info?.suggested > 0 && <span className="mt-1 block text-xs text-muted">Suggested: {info.suggested} (about 30 days of sales plus a safety buffer)</span>}
        </label>
        <label className="block">
          <span className="mb-1 block font-medium">Note <span className="font-normal text-muted">(optional)</span></span>
          <input className="field" maxLength={200} placeholder="e.g. Delivery from supplier, DR-1043" value={note} onChange={(e) => setNote(e.target.value)} />
        </label>
        {valid && <p className="rounded-lg bg-success-soft px-3 py-2 text-success">Stock after confirming: <b>{stock + n}</b>{product.alerts_waiting > 0 ? ` · ${product.alerts_waiting} waiting shopper${product.alerts_waiting === 1 ? '' : 's'} will be notified` : ''}</p>}
        {err && <p role="alert" className="text-danger">{err}</p>}
      </form>
    </Modal>
  );
}

/* ───────── Restock alerts ("Notify me when available") ───────── */

const ALERT_TONE = { waiting: 'primary', notified: 'success', closed: 'neutral' };
const DELIVERY = { logged: ['Logged', 'neutral', 'No email/SMS provider connected – kept in the outbox'], sent: ['Sent', 'success', 'Accepted by the messaging webhook'], failed: ['Failed', 'danger', ''] };

function RestockAlerts({ productId, refreshKey }) {
  const { showToast } = useToast();
  const { data, reload } = useLoad(() => AdminAPI.stockAlerts({ product_id: productId }), [productId, refreshKey], { admin: true, live: 'stock_alerts' });
  const [busy, setBusy] = useState(false);
  const run = async () => {
    setBusy(true);
    try {
      const d = await AdminAPI.runStockAlerts();
      showToast(d.message, true, 'Restock alerts');
      reload();
    } catch (e) {
      showToast(e.message, false);
    } finally {
      setBusy(false);
    }
  };
  if (!data) return null;
  const c = data.counts || {};
  return (
    <section>
      <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
        <h3 className="text-sm font-semibold">Restock alerts <span className="ml-1 font-normal text-muted">· {c.waiting || 0} waiting · {c.notified || 0} notified{c.closed ? ` · ${c.closed} closed` : ''}</span></h3>
        <button type="button" onClick={run} disabled={busy || !c.waiting} className="btn btn-secondary h-8 px-3 text-xs">{busy ? 'Checking…' : 'Check & send now'}</button>
      </div>
      {data.alerts.length === 0 ? (
        <p className="rounded-xl border border-dashed border-line px-3 py-5 text-center text-xs text-muted">Nobody has asked to be notified about this product yet.</p>
      ) : (
        <div className="max-h-64 overflow-auto rounded-xl border border-line">
          <table className="w-full min-w-[520px] text-left text-xs">
            <thead className="sticky top-0 bg-subtle text-[11px] uppercase tracking-wider text-muted">
              <tr><th className="px-3 py-2">Signed up</th><th className="px-3 py-2">Contact</th><th className="px-3 py-2">Status</th><th className="px-3 py-2">Message</th></tr>
            </thead>
            <tbody className="divide-y divide-line">
              {data.alerts.map((a) => {
                const del = a.delivery && DELIVERY[a.delivery.status];
                return (
                  <tr key={a.id}>
                    <td className="whitespace-nowrap px-3 py-2 text-muted">{dt(a.created_at)}</td>
                    <td className="px-3 py-2"><span className="mr-1.5 rounded bg-raised px-1.5 py-0.5 text-[10px] font-semibold uppercase">{a.channel}</span>{a.contact}{a.user_id && <span className="ml-1 text-muted">(customer)</span>}</td>
                    <td className="px-3 py-2"><Badge tone={ALERT_TONE[a.status]}>{a.status === 'closed' ? `Closed · ${String(a.closed_reason).replace('_', ' ')}` : a.status === 'notified' ? 'Notified' : 'Waiting'}</Badge>{a.notified_at && <span className="ml-1.5 text-muted">{dt(a.notified_at)}</span>}</td>
                    <td className="px-3 py-2">{del ? <span title={a.delivery.error || del[2]}><Badge tone={del[1]}>{del[0]}</Badge></span> : <span className="text-faint">—</span>}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
      <p className="mt-1.5 text-xs text-muted">
        Shoppers are messaged once, automatically, as soon as the item can be ordered again (checked after every stock change and every minute).
        {data.transport === 'log' && <> <b>No email/SMS provider is connected</b> – messages are kept in the outbox (logged) and logged-in customers get a bell notification. Set <code className="font-mono">MESSAGE_WEBHOOK_URL</code> to deliver them.</>}
      </p>
    </section>
  );
}

/** "₱1,795" or "₱4,490 – ₱4,990" */
export const priceText = (p) => money(p.price);
