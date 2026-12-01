import { useEffect, useMemo, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { AdminAPI } from '../../lib/api';
import { useLoad } from '../../lib/useLoad';
import { useToast } from '../../context/ToastContext';
import { useConfirm } from '../../context/ConfirmContext';
import { PageTitle, StatCard, Toolbar, SearchBox, Select, Tabs, Table, td, Badge, Modal, Loading, dt } from '../ui';
import { BoxIcon, CheckIcon, AlertIcon } from '../../components/Icons';

/**
 * Admin → Restocking (simple)
 *   Needs restock – out-of-stock / low-stock products with sales speed, days left and a suggested quantity.
 *                   "Restock" → confirm the quantity → the units are added to stock right away.
 *   History       – every restock (who, when, how many). Older supplier orders that were never received can
 *                   still be marked received or cancelled here.
 */
const LEVEL = { out: ['Out of stock', 'danger'], low: ['Low stock', 'warning'], ok: ['In stock', 'success'] };
const useDebounced = (v, ms = 300) => {
  const [d, setD] = useState(v);
  useEffect(() => {
    const t = setTimeout(() => setD(v.trim()), ms);
    return () => clearTimeout(t);
  }, [v, ms]);
  return d;
};
const newKey = () => (globalThis.crypto?.randomUUID?.() || `${Date.now()}-${Math.random().toString(36).slice(2)}`).replace(/[^A-Za-z0-9-]/g, '');

export default function Restocking() {
  const [params, setParams] = useSearchParams();
  const tab = params.get('tab') === 'history' ? 'history' : 'monitor';
  const [version, setVersion] = useState(0);
  const refresh = () => setVersion((v) => v + 1);
  const { data: mon } = useLoad(() => AdminAPI.restockMonitor({ level: 'attention' }), [version], { admin: true });
  const { data: hist } = useLoad(() => AdminAPI.restocks({}), [version], { admin: true });

  return (
    <>
      <PageTitle title="Restocking" text="See what is running low and add stock in one click." />
      <div className="mb-5 grid grid-cols-1 gap-3 sm:grid-cols-3">
        <StatCard label="Out of stock" value={mon?.counts.out ?? '–'} icon={AlertIcon} tone={mon?.counts.out ? 'danger' : 'neutral'} hint="Can't be ordered right now" />
        <StatCard label="Low stock" value={mon?.counts.low ?? '–'} icon={BoxIcon} tone={mon?.counts.low ? 'warning' : 'neutral'} hint={`${mon?.low_stock_threshold ?? 5} units or fewer`} />
        <StatCard label="Restocked (30 days)" value={hist?.summary?.received_30d ?? '–'} icon={CheckIcon} tone="success" hint="Units added to stock" />
      </div>
      <div className="mb-4">
        <Tabs value={tab} onChange={(t) => setParams(t === 'history' ? { tab: 'history' } : {}, { replace: true })} items={[['monitor', 'Needs restock', mon ? mon.counts.out + mon.counts.low || undefined : undefined], ['history', 'History']]} />
      </div>
      {tab === 'monitor' ? <Monitor version={version} onDone={refresh} /> : <History version={version} onChanged={refresh} />}
    </>
  );
}

/* ───────────── Needs restock ───────────── */
function Monitor({ version, onDone }) {
  const [level, setLevel] = useState('attention');
  const [search, setSearch] = useState('');
  const q = useDebounced(search);
  const [target, setTarget] = useState(null); // row being restocked
  const { data, error } = useLoad(() => AdminAPI.restockMonitor({ level, search: q }), [level, q, version], { admin: true });
  const rows = data?.rows || [];

  return (
    <>
      <Toolbar>
        <SearchBox value={search} onChange={setSearch} placeholder="Search products…" />
        <Select value={level} onChange={setLevel} label="Stock level" className="pr-9 md:min-w-[230px]">
          <option value="attention">Needs restock ({data ? data.counts.out + data.counts.low : '…'})</option>
          <option value="out">Out of stock ({data?.counts.out ?? '…'})</option>
          <option value="low">Low stock ({data?.counts.low ?? '…'})</option>
          <option value="all">All products</option>
        </Select>
        <p className="text-xs text-muted md:ml-auto">Suggested = about 30 days of sales plus a safety buffer · sales from the last {data?.sales_days ?? 30} days</p>
      </Toolbar>
      {error ? <p className="card p-6 text-sm text-danger">{error}</p> : !data ? <Loading /> : (
        <Table
          head={['Product', 'Status', { label: 'In stock', className: 'text-right' }, { label: 'Sold (30d)', className: 'text-right' }, { label: 'Days left', className: 'text-right' }, { label: 'Suggested', className: 'text-right' }, '']}
          empty={rows.length === 0 && (level === 'attention' ? 'Everything is well stocked. 🎉' : 'No products match.')}
        >
          {rows.map((r) => {
            const [label, tone] = LEVEL[r.level];
            return (
              <tr key={r.product_id} className="hover:bg-raised">
                <td className={td}>
                  <div className="flex w-[280px] max-w-[300px] items-center gap-3 xl:w-[340px] xl:max-w-[360px]">
                    {r.image ? <img src={r.image} alt="" className="h-10 w-10 shrink-0 rounded-lg border border-line bg-white object-contain" /> : <span className="h-10 w-10 shrink-0 rounded-lg bg-raised" />}
                    <div className="min-w-0"><p className="truncate font-medium">{r.name}</p><p className="truncate text-xs text-muted">{r.category}</p></div>
                  </div>
                </td>
                <td className={td}>
                  <div className="flex flex-col items-start gap-1">
                    <Badge tone={tone}>{label}</Badge>
                    {r.waiting_alerts > 0 && <span className="text-[11px] text-muted">{r.waiting_alerts} shopper{r.waiting_alerts === 1 ? '' : 's'} waiting</span>}
                  </div>
                </td>
                <td className={`${td} text-right tabular-nums`}><span className={`font-semibold ${r.stock <= 0 ? 'text-danger' : ''}`}>{r.stock}</span>{r.held > 0 && <span className="block whitespace-nowrap text-[11px] text-muted" title="Already taken by orders waiting for confirmation">+{r.held} reserved</span>}</td>
                <td className={`${td} text-right tabular-nums`}>{r.sold30 || <span className="text-faint">0</span>}</td>
                <td className={`${td} text-right tabular-nums`}>{r.days_left == null ? <span className="text-faint">–</span> : <span className={r.days_left <= 7 ? 'font-semibold text-danger' : ''}>{r.days_left}</span>}</td>
                <td className={`${td} text-right font-semibold tabular-nums`}>{r.suggested || <span className="font-normal text-faint">–</span>}</td>
                <td className={`${td} text-right`}><button type="button" className="btn btn-primary h-8 whitespace-nowrap px-3 text-xs" onClick={() => setTarget(r)}>Restock</button></td>
              </tr>
            );
          })}
        </Table>
      )}
      {target && <RestockModal row={target} onClose={() => setTarget(null)} onDone={() => { setTarget(null); onDone(); }} />}
    </>
  );
}

/** Confirm box: quantity (pre-filled with the suggestion) → units added to stock immediately. */
function RestockModal({ row, onClose, onDone }) {
  const { showToast } = useToast();
  const [qty, setQty] = useState(String(Math.max(row.suggested || 0, 1)));
  const [note, setNote] = useState('');
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);
  const key = useMemo(newKey, []); // one key per confirmation – a double click never adds twice
  const n = Number(qty);
  const valid = Number.isInteger(n) && n >= 1 && n <= 10000;

  const confirm = async (e) => {
    e?.preventDefault();
    if (!valid) return setErr('Enter a quantity from 1 to 10,000.');
    setBusy(true);
    setErr('');
    try {
      const d = await AdminAPI.quickRestock({ product_id: row.product_id, qty: n, note: note.trim(), key });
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
      title="Restock product"
      footer={<><button type="button" onClick={onClose} disabled={busy} className="btn btn-secondary h-10 px-4 text-sm">Cancel</button><button type="button" onClick={confirm} disabled={busy || !valid} className="btn btn-primary h-10 px-5 text-sm">{busy ? 'Adding…' : `Confirm – add ${valid ? n : ''} unit${n === 1 ? '' : 's'}`}</button></>}
    >
      <form onSubmit={confirm} noValidate className="space-y-4 text-sm">
        <div className="flex items-center gap-3">
          {row.image ? <img src={row.image} alt="" className="h-12 w-12 shrink-0 rounded-lg border border-line bg-white object-contain" /> : <span className="h-12 w-12 shrink-0 rounded-lg bg-raised" />}
          <div className="min-w-0">
            <p className="font-medium">{row.name}</p>
            <p className="text-xs text-muted">In stock now: <b className={row.stock <= 0 ? 'text-danger' : 'text-fg'}>{row.stock}</b>{row.sold30 ? ` · ${row.sold30} sold in 30 days` : ''}</p>
          </div>
        </div>
        <label className="block">
          <span className="mb-1 block font-medium">Quantity to add</span>
          <input type="number" min="1" max="10000" step="1" inputMode="numeric" autoFocus className="field text-base tabular-nums" value={qty} onChange={(e) => setQty(e.target.value.replace(/[^\d]/g, '').slice(0, 5))} aria-label="Quantity to add" />
          {row.suggested > 0 && <span className="mt-1 block text-xs text-muted">Suggested: {row.suggested}</span>}
        </label>
        <label className="block">
          <span className="mb-1 block font-medium">Note <span className="font-normal text-muted">(optional)</span></span>
          <input className="field" maxLength={200} placeholder="e.g. Delivery from supplier, DR-1043" value={note} onChange={(e) => setNote(e.target.value)} />
        </label>
        {valid && <p className="rounded-lg bg-success-soft px-3 py-2 text-success">New stock after confirming: <b>{row.stock + n}</b>{row.waiting_alerts > 0 ? ` · ${row.waiting_alerts} waiting shopper${row.waiting_alerts === 1 ? '' : 's'} will be notified` : ''}</p>}
        {err && <p role="alert" className="text-danger">{err}</p>}
      </form>
    </Modal>
  );
}

/* ───────────── History ───────────── */
function History({ version, onChanged }) {
  const { showToast } = useToast();
  const confirm = useConfirm();
  const [search, setSearch] = useState('');
  const q = useDebounced(search);
  const [busy, setBusy] = useState('');
  const { data, error, reload } = useLoad(() => AdminAPI.restocks({ search: q }), [q, version], { admin: true });
  const rows = data?.restocks || [];
  const open = (r) => ['ordered', 'partial'].includes(r.status);

  const markReceived = async (r) => {
    const left = r.items.filter((l) => l.qty_ordered > l.qty_received).map((l) => ({ product_id: l.product_id, qty: l.qty_ordered - l.qty_received }));
    if (!(await confirm({ title: `Mark ${r.restock_number} as received?`, message: `${left.reduce((s, l) => s + l.qty, 0)} unit(s) will be added to stock now.`, confirmText: 'Mark received' }))) return;
    setBusy(r.id);
    try {
      showToast((await AdminAPI.receiveRestock(r.id, { lines: left, note: 'Marked received from history' })).message, true);
      reload();
      onChanged();
    } catch (e) {
      showToast(e.message, false);
    } finally {
      setBusy('');
    }
  };
  const cancelOld = async (r) => {
    if (!(await confirm({ title: `Cancel ${r.restock_number}?`, message: 'Nothing is added to stock. Units already received stay in stock.', confirmText: 'Cancel order', danger: true }))) return;
    setBusy(r.id);
    try {
      showToast((await AdminAPI.cancelRestock(r.id, 'Cancelled from history')).message, true);
      reload();
      onChanged();
    } catch (e) {
      showToast(e.message, false);
    } finally {
      setBusy('');
    }
  };

  return (
    <>
      <Toolbar>
        <SearchBox value={search} onChange={setSearch} placeholder="Search product or RS number…" />
      </Toolbar>
      {error ? <p className="card p-6 text-sm text-danger">{error}</p> : !data ? <Loading /> : (
        <Table head={['Date', 'Product', { label: 'Units added', className: 'text-right' }, 'By', 'Note', '']} empty={rows.length === 0 && 'No restocks yet.'}>
          {rows.map((r) => (
            <tr key={r.id} className="hover:bg-raised">
              <td className={`${td} whitespace-nowrap`}><p>{dt(r.received_at || r.last_received_at || r.created_at)}</p><p className="font-mono text-[11px] text-faint">{r.restock_number}</p></td>
              <td className={td}><div className="max-w-[300px]">{r.items.map((l) => <p key={l.product_id} className="truncate">{l.product_name}{r.items.length > 1 ? <span className="text-muted"> ×{l.qty_received}</span> : null}</p>)}</div></td>
              <td className={`${td} text-right font-semibold tabular-nums text-success`}>+{r.units_received}{open(r) && <span className="block text-[11px] font-normal text-muted">{r.units_left} not received</span>}</td>
              <td className={`${td} whitespace-nowrap text-muted`}>{r.created_by || '—'}</td>
              <td className={`${td} max-w-[180px] truncate text-muted`} title={r.notes || r.supplier}>{r.notes || r.supplier || '—'}</td>
              <td className={`${td} whitespace-nowrap pr-5 text-right`}>
                {open(r) ? (
                  <div className="flex justify-end gap-2">
                    <button type="button" disabled={busy === r.id} onClick={() => markReceived(r)} className="btn btn-primary h-8 whitespace-nowrap px-3 text-xs">Mark received</button>
                    <button type="button" disabled={busy === r.id} onClick={() => cancelOld(r)} className="btn btn-secondary h-8 px-3 text-xs">Cancel</button>
                  </div>
                ) : r.status === 'cancelled' ? <Badge tone="neutral">Cancelled</Badge> : <Badge tone="success">Added</Badge>}
              </td>
            </tr>
          ))}
        </Table>
      )}
    </>
  );
}
