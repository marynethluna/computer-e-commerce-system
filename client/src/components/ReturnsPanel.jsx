import { useState } from 'react';
import { Link } from 'react-router-dom';
import Modal from './Modal';
import PhotoPicker from './PhotoPicker';
import { ReturnBadge } from './OrderTimeline';
import { Field } from './form/Fields';
import { SupportAPI } from '../lib/api';
import { useToast } from '../context/ToastContext';
import { peso, imgSrc } from '../lib/format';
import { RETURN_META, RETURN_STEPS, COURIERS, REFUND_META, fmtDate } from '../lib/orderStatus';
import { RefundRecords } from './MoneyRecords';
import { CheckIcon, ReturnIcon, TruckIcon, ChatIcon, CloseIcon } from './Icons';


/** Progress for one request – skips steps that do not apply (no return shipment / replacement). */
function ReturnProgress({ r }) {
  if (r.status === 'rejected') {
    return (
      <div className="flex items-center gap-2 rounded-lg bg-danger-soft px-3 py-2 text-sm text-danger">
        <CloseIcon className="h-4 w-4 shrink-0" /> Request rejected
      </div>
    );
  }
  const skip = new Set();
  if (!r.require_return) ['awaiting_shipment', 'in_transit', 'returned'].forEach((s) => skip.add(s));
  if (r.request_type === 'replacement') ['refund_processing', 'refunded'].forEach((s) => skip.add(s));
  const steps = RETURN_STEPS.filter((s) => !skip.has(s));
  const reached = new Set((r.history || []).map((h) => h.status));
  const cur = steps.indexOf(r.status);
  return (
    <ol className="flex gap-0 overflow-x-auto pb-1" aria-label="Return progress">
      {steps.map((s, i) => {
        const done = i <= cur || reached.has(s);
        return (
          <li key={s} className="relative flex min-w-[84px] flex-1 flex-col items-center text-center" aria-current={i === cur ? 'step' : undefined}>
            {i < steps.length - 1 && <span aria-hidden="true" className={`absolute left-1/2 top-3 h-0.5 w-full ${i < cur ? 'bg-accent' : 'bg-line'}`} />}
            <span className={`relative z-10 flex h-6 w-6 items-center justify-center rounded-full border-2 text-[10px] font-semibold ${done ? 'border-accent bg-accent text-on-accent' : 'border-line bg-surface text-faint'} ${i === cur ? 'ring-4 ring-accent-soft' : ''}`}>
              {done ? <CheckIcon className="h-3 w-3" /> : i + 1}
            </span>
            <span className={`mt-1.5 px-1 text-[10px] font-medium leading-tight sm:text-[11px] ${done ? 'text-fg' : 'text-faint'}`}>{RETURN_META[s].label}</span>
          </li>
        );
      })}
    </ol>
  );
}

function ShipModal({ r, onClose, onDone }) {
  const { showToast } = useToast();
  const [f, setF] = useState({ courier: COURIERS[1], tracking_number: '' });
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);
  const submit = async () => {
    if (!/^[A-Za-z0-9-]{4,40}$/.test(f.tracking_number.trim())) return setErr('Enter a valid tracking number.');
    setBusy(true);
    try {
      const d = await SupportAPI.shipReturn(r.id, f);
      showToast(d.message, true);
      onDone();
      onClose();
    } catch (e) {
      setErr(e.message);
    } finally {
      setBusy(false);
    }
  };
  return (
    <Modal open onClose={onClose} title="I've shipped the item" footer={<><button type="button" onClick={onClose} className="btn btn-secondary h-10 text-sm">Cancel</button><button type="button" onClick={submit} disabled={busy} className="btn btn-accent h-10 text-sm">{busy ? 'Saving…' : 'Save shipment'}</button></>}>
      <div className="space-y-4">
        <Field label="Courier" htmlFor="rs-courier" required>
          <select id="rs-courier" className="field" value={f.courier} onChange={(e) => setF({ ...f, courier: e.target.value })}>
            {[...COURIERS.filter((c) => c !== 'HEXORA rider'), 'Dropped off at the store'].map((c) => <option key={c}>{c}</option>)}
          </select>
        </Field>
        <Field label={f.courier === 'Dropped off at the store' ? 'Receipt / reference no.' : 'Tracking number'} htmlFor="rs-track" required>
          <input id="rs-track" className={`field font-mono ${err ? 'border-danger' : ''}`} maxLength={40} value={f.tracking_number} onChange={(e) => setF({ ...f, tracking_number: e.target.value.replace(/[^A-Za-z0-9-]/g, '') })} />
        </Field>
        {err && <p className="text-sm text-danger" role="alert">{err}</p>}
      </div>
    </Modal>
  );
}

function ReplyModal({ r, onClose, onDone }) {
  const { showToast } = useToast();
  const [msg, setMsg] = useState('');
  const [photos, setPhotos] = useState([]);
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);
  const submit = async () => {
    if (msg.trim().length < 5) return setErr('Please write at least 5 characters.');
    setBusy(true);
    try {
      const d = await SupportAPI.respondReturn(r.id, { message: msg.trim(), photos });
      showToast(d.message, true);
      onDone();
      onClose();
    } catch (e) {
      setErr(e.message);
    } finally {
      setBusy(false);
    }
  };
  return (
    <Modal open onClose={onClose} title="Send more information" footer={<><button type="button" onClick={onClose} className="btn btn-secondary h-10 text-sm">Cancel</button><button type="button" onClick={submit} disabled={busy} className="btn btn-accent h-10 text-sm">{busy ? 'Sending…' : 'Send reply'}</button></>}>
      <div className="space-y-4">
        <p className="rounded-lg bg-raised p-3 text-sm"><span className="font-medium">Seller asked:</span> {r.info_request?.message}</p>
        <Field label="Your reply" htmlFor="rr-msg" required><textarea id="rr-msg" className="field min-h-[90px]" maxLength={1000} value={msg} onChange={(e) => setMsg(e.target.value)} /></Field>
        <PhotoPicker value={photos} onChange={setPhotos} max={4} />
        {err && <p className="text-sm text-danger" role="alert">{err}</p>}
      </div>
    </Modal>
  );
}

/** My Purchases → Returns: every request with progress, seller response, instructions and next step. */
export default function ReturnsPanel({ list, reload }) {
  const [modal, setModal] = useState(null);
  if (!list.length)
    return (
      <div className="card flex flex-col items-center px-6 py-14 text-center">
        <span className="flex h-12 w-12 items-center justify-center rounded-full bg-accent-soft text-accent-ink"><ReturnIcon className="h-6 w-6" /></span>
        <p className="mt-4 font-semibold">No return or refund requests</p>
        <p className="mt-1 max-w-sm text-sm text-muted">Use “Return / refund” on a delivered order within the return period if something is wrong with an item.</p>
      </div>
    );
  return (
    <ul className="space-y-4">
      {list.map((r) => (
        <li key={r.id} className="card overflow-hidden">
          <div className="flex flex-wrap items-center gap-x-4 gap-y-1 border-b border-line bg-subtle px-5 py-3 text-sm">
            <span className="font-mono font-semibold">{r.request_number}</span>
            <Link to={`/orders/${encodeURIComponent(r.order_number)}`} className="text-muted hover:text-accent-ink">Order {r.order_number}</Link>
            <span className="text-muted">{fmtDate(r.created_at, false)}</span>
            <span className="ml-auto"><ReturnBadge status={r.status} /></span>
          </div>
          <div className="space-y-4 p-5">
            <div className="flex items-start gap-3">
              <span className="media-thumb h-14 w-14 p-1"><img src={imgSrc(r)} alt="" /></span>
              <div className="min-w-0 flex-1 text-sm">
                <p className="font-medium">{r.product_name}</p>
                {r.variation && <p className="text-xs text-muted">Variation: <span className="text-fg">{r.variation}</span>{r.sku ? <span className="ml-1.5 font-mono text-faint">{r.sku}</span> : null}</p>}
                <p className="text-muted">{r.request_type === 'replacement' ? 'Replacement' : r.request_type === 'return' ? 'Return & refund' : 'Refund'} · x{r.quantity || 1} · {r.reason_category}</p>
                <p className="mt-1 line-clamp-2 text-muted">“{r.reason}”</p>
              </div>
              {r.refund?.amount > 0 && <div className="text-right text-sm"><p className="text-xs text-muted">{REFUND_META[r.refund.status]?.label || 'Refund'}</p><p className="font-semibold">{peso(r.refund.amount)}</p></div>}
            </div>
            {(r.photos?.length > 0 || r.damage_photo_path) && (
              <div className="flex flex-wrap gap-2">
                {[...(r.photos || []), ...(r.damage_photo_path ? [r.damage_photo_path] : [])].map((p) => (
                  <a key={p} href={p} target="_blank" rel="noreferrer" className="h-14 w-14 overflow-hidden rounded-lg border border-line"><img src={p} alt="Evidence" className="h-full w-full object-cover" /></a>
                ))}
              </div>
            )}
            <ReturnProgress r={r} />
            {r.admin_note && (
              <div className="rounded-xl border border-line bg-raised p-3 text-sm">
                <p className="mb-0.5 text-xs font-semibold uppercase tracking-wide text-muted">Seller response</p>
                <p className="whitespace-pre-line">{r.admin_note}</p>
              </div>
            )}
            {r.instructions && ['awaiting_shipment', 'approved'].includes(r.status) && (
              <div className="rounded-xl border border-accent-soft-line bg-accent-soft p-3 text-sm">
                <p className="mb-0.5 text-xs font-semibold uppercase tracking-wide text-accent-ink">Return instructions</p>
                <p className="whitespace-pre-line text-fg">{r.instructions}</p>
              </div>
            )}
            {r.return_shipment?.tracking_number && <p className="text-sm text-muted"><TruckIcon className="mr-1 inline h-4 w-4" /> Sent via {r.return_shipment.courier} · <span className="font-mono">{r.return_shipment.tracking_number}</span> · {fmtDate(r.return_shipment.shipped_at)}</p>}
            {r.refund && <RefundRecords refunds={[r.refund]} />}
            <details className="text-sm">
              <summary className="cursor-pointer font-medium text-muted hover:text-fg">Request history ({(r.history || []).length})</summary>
              <ul className="mt-2 space-y-1.5 border-l-2 border-line pl-4">
                {[...(r.history || [])].reverse().map((h, i) => (
                  <li key={i}><span className="font-medium">{RETURN_META[h.status]?.label || h.status}</span>{h.note ? ` – ${h.note}` : ''} <span className="text-xs text-muted">· {fmtDate(h.at)} · {h.actor_type === 'customer' ? 'You' : 'HEXORA TECH'}</span></li>
                ))}
              </ul>
            </details>
            <div className="flex flex-wrap justify-end gap-2">
              {r.status === 'under_review' && r.info_request?.message && !r.info_request?.responded_at && (
                <button type="button" onClick={() => setModal({ kind: 'reply', r })} className="btn btn-accent h-9 px-4 text-sm"><ChatIcon className="h-4 w-4" /> Reply to seller</button>
              )}
              {r.status === 'awaiting_shipment' && <button type="button" onClick={() => setModal({ kind: 'ship', r })} className="btn btn-accent h-9 px-4 text-sm"><TruckIcon className="h-4 w-4" /> I've shipped the item</button>}
            </div>
          </div>
        </li>
      ))}
      {modal?.kind === 'ship' && <ShipModal r={modal.r} onClose={() => setModal(null)} onDone={reload} />}
      {modal?.kind === 'reply' && <ReplyModal r={modal.r} onClose={() => setModal(null)} onDone={reload} />}
    </ul>
  );
}
