import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import Modal from './Modal';
import PhotoPicker from './PhotoPicker';
import { TrackingTimeline } from './OrderTimeline';
import { Field, StarInput } from './form/Fields';
import { OrdersAPI, SupportAPI } from '../lib/api';
import { useToast } from '../context/ToastContext';
import { useConfirm } from '../context/ConfirmContext';
import { peso, imgSrc } from '../lib/format';
import { PAY_LABEL, CANCEL_REASONS, OPEN_RETURN, fmtDate, timeLeft } from '../lib/orderStatus';
import { CreditCardIcon, TruckIcon, BoxIcon, StarIcon, ReturnIcon, CloseIcon, CheckBadgeIcon } from './Icons';

const Err = ({ children }) => (children ? <p className="rounded-lg bg-danger-soft px-3 py-2 text-sm text-danger" role="alert">{children}</p> : null);
const ItemLine = ({ it, extra }) => (
  <div className="flex items-center gap-3">
    <span className="media-thumb h-12 w-12 p-1"><img src={imgSrc(it)} alt="" /></span>
    <div className="min-w-0 flex-1">
      <p className="line-clamp-1 text-sm font-medium">{it.product_name}</p>
      <p className="text-xs text-muted">x{it.quantity}</p>
    </div>
    {extra}
  </div>
);

/* ───────── Pay now (also opened by Checkout right after an online-payment order is placed) ───────── */
export function PayModal({ order, onClose, onDone, onSubmitted, laterLabel = 'Later', intro = null }) {
  const { showToast } = useToast();
  const [ref, setRef] = useState('');
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);
  const acct = order.payment_accounts;
  const simulate = async () => {
    setBusy(true);
    setErr('');
    try {
      const d = await OrdersAPI.simulatePay(order.order_number);
      onDone(d.order);
      showToast(d.message, true, 'Simulated payment submitted');
      (onSubmitted || onClose)();
    } catch (e2) {
      setErr(e2.message);
    } finally {
      setBusy(false);
    }
  };
  const submit = async (e) => {
    e.preventDefault();
    if (!/^[A-Za-z0-9-]{6,30}$/.test(ref.trim())) return setErr('Enter the reference number from your payment receipt (6–30 letters or digits).');
    setBusy(true);
    setErr('');
    try {
      const d = await OrdersAPI.pay(order.order_number, ref.trim());
      onDone(d.order);
      showToast(d.message, true, 'Payment submitted');
      (onSubmitted || onClose)();
    } catch (e2) {
      setErr(e2.message);
    } finally {
      setBusy(false);
    }
  };
  return (
    <Modal open onClose={onClose} title={`Pay for ${order.order_number}`} footer={<><button type="button" onClick={onClose} className="btn btn-secondary h-10 text-sm">{laterLabel}</button><button form="pay-form" disabled={busy} className="btn btn-accent h-10 text-sm">{busy ? 'Submitting…' : 'Submit payment'}</button></>}>
      <form id="pay-form" onSubmit={submit} className="space-y-4" noValidate>
        {intro && <p className="flex items-start gap-2 rounded-xl border border-success/30 bg-success-soft px-4 py-3 text-sm text-fg"><CheckBadgeIcon className="mt-0.5 h-4 w-4 shrink-0 text-success" /> <span>{intro}</span></p>}
        <div className="flex items-baseline justify-between rounded-xl bg-accent-soft px-4 py-3">
          <span className="text-sm font-medium text-accent-ink">Amount to pay</span>
          <span className="font-display text-2xl font-semibold text-accent-ink">{peso(order.total)}</span>
        </div>
        {order.payment_deadline && <p className="text-sm text-muted">Pay before <span className="font-semibold text-fg">{fmtDate(order.payment_deadline)}</span> ({timeLeft(order.payment_deadline)}). Unpaid orders are cancelled automatically.</p>}
        {acct && (
          <ol className="space-y-2 rounded-xl border border-line p-4 text-sm">
            <li>1. Open your <b>{PAY_LABEL[order.payment_method]}</b> app{order.payment_account ? <> (account {order.payment_account})</> : null}.</li>
            <li>2. Send exactly <b>{peso(order.total)}</b> to <b>{acct.label}</b> · <span className="font-mono font-semibold">{acct.number}</span> ({acct.name}).</li>
            <li>3. Use <span className="font-mono">{order.order_number}</span> as the message / remarks.</li>
            <li>4. Enter the transaction reference number below.</li>
          </ol>
        )}
        {order.payment_note && <Err>Previous payment was not verified: {order.payment_note}</Err>}
        <Field label="Transaction reference number" htmlFor="pay-ref" required help="Found on your payment receipt, e.g. 1009223456789.">
          <input id="pay-ref" className={`field font-mono ${err ? 'border-danger' : ''}`} value={ref} maxLength={30} onChange={(e) => setRef(e.target.value.replace(/[^A-Za-z0-9-]/g, ''))} placeholder="1009223456789" autoFocus />
        </Field>
        <Err>{err}</Err>
        {order.payment_simulation && (
          <div className="rounded-xl border border-dashed border-warning/70 bg-warning/5 p-4 text-sm">
            <p className="flex items-center gap-2 font-semibold text-warning"><span className="rounded border border-warning px-1.5 font-mono text-[10px] uppercase tracking-wider">Simulated</span> Demo payment</p>
            <p className="mt-1 text-xs text-muted">No real payment gateway is connected to this store. The simulator creates a clearly labelled test payment (SIM-…) that a store admin must still confirm before the order counts as paid. No money is moved.</p>
            <button type="button" onClick={simulate} disabled={busy} className="btn btn-secondary mt-3 h-9 text-xs">Simulate {PAY_LABEL[order.payment_method]} payment</button>
          </div>
        )}
      </form>
    </Modal>
  );
}

/* ───────── Cancel / request cancellation ───────── */
function CancelModal({ order, onClose, onDone }) {
  const { showToast } = useToast();
  const request = order.actions?.cancel === 'request';
  const [reason, setReason] = useState('');
  const [other, setOther] = useState('');
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);
  const paid = ['paid', 'verifying'].includes(order.payment_status) && order.payment_method !== 'cod';
  const submit = async () => {
    const why = reason === 'other' ? other.trim() : reason;
    if (!why || why.length < 3) return setErr('Please choose a reason.');
    setBusy(true);
    setErr('');
    try {
      const d = await OrdersAPI.cancel(order.order_number, why);
      onDone(d.order);
      showToast(d.message, true, request ? 'Request sent' : 'Order cancelled');
      onClose();
    } catch (e) {
      setErr(e.message);
    } finally {
      setBusy(false);
    }
  };
  return (
    <Modal open onClose={onClose} title={request ? 'Request cancellation' : 'Cancel order'} footer={<><button type="button" onClick={onClose} className="btn btn-secondary h-10 text-sm">Keep order</button><button type="button" onClick={submit} disabled={busy} className="btn h-10 bg-danger text-sm text-white hover:opacity-90">{busy ? 'Sending…' : request ? 'Send request' : 'Cancel order'}</button></>}>
      <div className="space-y-4">
        <p className="text-sm text-muted">
          {request ? 'The seller is already preparing this order, so cancellation needs their approval. You will be notified of their decision.' : 'Your order will be cancelled right away and the items released.'}
          {paid && ' A refund record is created automatically and paid back to your original account – you can follow its progress on the order page.'}
        </p>
        <fieldset className="space-y-2">
          <legend className="mb-2 text-sm font-medium">Reason <span className="text-danger">*</span></legend>
          {[...CANCEL_REASONS, 'other'].map((r) => (
            <label key={r} className={`flex cursor-pointer items-center gap-3 rounded-lg border px-3 py-2.5 text-sm ${reason === r ? 'border-accent bg-accent-soft' : 'border-line hover:bg-raised'}`}>
              <input type="radio" name="cancel-reason" checked={reason === r} onChange={() => setReason(r)} className="accent-[var(--hx-accent)]" />
              {r === 'other' ? 'Other reason' : r}
            </label>
          ))}
        </fieldset>
        {reason === 'other' && <textarea className="field min-h-[80px]" maxLength={200} placeholder="Tell us why…" value={other} onChange={(e) => setOther(e.target.value)} aria-label="Other reason" />}
        <Err>{err}</Err>
      </div>
    </Modal>
  );
}

/* ───────── Rate items ───────── */
function ReviewModal({ order, onClose, onDone }) {
  const { showToast } = useToast();
  const pending = order.items.filter((it, i, all) => !(order.reviewed_product_ids || []).includes(it.product_id) && all.findIndex((x) => x.product_id === it.product_id) === i);
  const [pid, setPid] = useState(pending[0]?.product_id);
  const [rating, setRating] = useState(5);
  const [text, setText] = useState('');
  const [photos, setPhotos] = useState([]);
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);
  const item = pending.find((i) => i.product_id === pid);
  const submit = async () => {
    if (text.trim().length < 3) return setErr('Please write a short review (at least 3 characters).');
    setBusy(true);
    setErr('');
    try {
      const d = await OrdersAPI.review(order.order_number, { product_id: pid, rating, review: text.trim(), photos });
      onDone(d.order);
      showToast('Thanks for your review!', true, 'Review posted');
      const left = d.order.items.filter((it, i, all) => !(d.order.reviewed_product_ids || []).includes(it.product_id) && all.findIndex((x) => x.product_id === it.product_id) === i);
      if (left.length) {
        setPid(left[0].product_id);
        setRating(5);
        setText('');
        setPhotos([]);
      } else onClose();
    } catch (e) {
      setErr(e.message);
    } finally {
      setBusy(false);
    }
  };
  if (!item) return null;
  return (
    <Modal open onClose={onClose} title="Rate your items" size="max-w-xl" footer={<><button type="button" onClick={onClose} className="btn btn-secondary h-10 text-sm">Close</button><button type="button" onClick={submit} disabled={busy} className="btn btn-accent h-10 text-sm">{busy ? 'Posting…' : 'Submit review'}</button></>}>
      <div className="space-y-5">
        {pending.length > 1 && (
          <div className="flex gap-2 overflow-x-auto pb-1" role="tablist" aria-label="Choose item">
            {pending.map((it) => (
              <button key={it.product_id} type="button" role="tab" aria-selected={pid === it.product_id} onClick={() => setPid(it.product_id)} className={`media-thumb h-14 w-14 p-1 ${pid === it.product_id ? 'ring-2 ring-accent' : 'opacity-70'}`} title={it.product_name}>
                <img src={imgSrc(it)} alt={it.product_name} />
              </button>
            ))}
          </div>
        )}
        <ItemLine it={item} />
        <div><p className="mb-1.5 text-sm font-medium">Product quality <span className="text-danger">*</span></p><StarInput value={rating} onChange={setRating} name={`rate-${pid}`} /></div>
        <Field label="Your review" htmlFor="rv-text" required>
          <textarea id="rv-text" className="field min-h-[110px]" maxLength={1000} placeholder="How is the performance, build quality and packaging?" value={text} onChange={(e) => setText(e.target.value)} />
        </Field>
        <div><p className="mb-1.5 text-sm font-medium">Photos <span className="font-normal text-muted">(optional)</span></p><PhotoPicker value={photos} onChange={setPhotos} max={3} /></div>
        <Err>{err}</Err>
      </div>
    </Modal>
  );
}

/* ───────── Return / refund request ───────── */
function ReturnModal({ order, onClose, onDone }) {
  const { showToast } = useToast();
  const [opts, setOpts] = useState(null);
  const ik = (x) => String(x.product_id); // one return request per product per order
  const open = new Set((order.returns || []).filter((r) => OPEN_RETURN.includes(r.status)).map(ik));
  const items = order.items.filter((it, i, all) => !open.has(ik(it)) && all.findIndex((x) => ik(x) === ik(it)) === i);
  const [f, setF] = useState({ line: items[0] ? ik(items[0]) : '', quantity: 1, request_type: 'refund', reason_category: '', reason: '', product_condition: 'Opened – like new' });
  const [photos, setPhotos] = useState([]);
  const [err, setErr] = useState('');
  const [tried, setTried] = useState(false);
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    SupportAPI.returnEligible().then(setOpts).catch((e) => setErr(e.message));
  }, []);
  const item = items.find((i) => ik(i) === f.line);
  const set = (k) => (e) => setF((x) => ({ ...x, [k]: e.target.value }));
  const submit = async () => {
    setTried(true);
    if (!f.reason_category) return setErr('Please choose a reason.');
    if (f.reason.trim().length < 15) return setErr('Please describe the problem (at least 15 characters).');
    if (!photos.length) return setErr('Please add at least one photo.');
    setBusy(true);
    setErr('');
    try {
      const { line: _line, ...rest } = f;
      const d = await SupportAPI.createReturn({ ...rest, order_number: order.order_number, product_id: item.product_id, quantity: Number(f.quantity), photos });
      showToast(d.message, true, 'Request submitted');
      onDone();
      onClose();
    } catch (e) {
      setErr(e.message);
    } finally {
      setBusy(false);
    }
  };
  return (
    <Modal open onClose={onClose} title="Request return / refund" size="max-w-xl" footer={<><button type="button" onClick={onClose} className="btn btn-secondary h-10 text-sm">Cancel</button><button type="button" onClick={submit} disabled={busy || !item} className="btn btn-accent h-10 text-sm">{busy ? 'Submitting…' : 'Submit request'}</button></>}>
      {!items.length ? (
        <p className="text-sm text-muted">Every item in this order already has an open request.</p>
      ) : (
        <div className="space-y-4">
          {order.return_until && <p className="rounded-lg bg-accent-soft px-3 py-2 text-sm text-accent-ink">You can request a return/refund until <b>{fmtDate(order.return_until)}</b> ({order.return_window_days || 7} days after the order was confirmed as received). The seller reviews every request before you send anything back – requests filed in time are processed even after this date.</p>}
          <Field label="Item" htmlFor="rt-item" required>
            <select id="rt-item" className="field" value={f.line} onChange={(e) => setF((x) => ({ ...x, line: e.target.value, quantity: 1 }))}>
              {items.map((it) => <option key={ik(it)} value={ik(it)}>{it.product_name} (x{it.quantity})</option>)}
            </select>
          </Field>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <Field label="Quantity" htmlFor="rt-qty" required>
              <select id="rt-qty" className="field" value={f.quantity} onChange={set('quantity')}>
                {Array.from({ length: item?.quantity || 1 }, (_, i) => <option key={i + 1} value={i + 1}>{i + 1}</option>)}
              </select>
            </Field>
            <Field label="I would like a" htmlFor="rt-type" required>
              <select id="rt-type" className="field" value={f.request_type} onChange={set('request_type')}>
                <option value="refund">Refund</option>
                <option value="return">Return & refund</option>
                <option value="replacement">Replacement</option>
              </select>
            </Field>
          </div>
          <Field label="Reason" htmlFor="rt-reason" required>
            <select id="rt-reason" className={`field ${tried && !f.reason_category ? 'border-danger' : ''}`} value={f.reason_category} onChange={set('reason_category')}>
              <option value="">Choose a reason…</option>
              {(opts?.reasons || []).map((r) => <option key={r}>{r}</option>)}
            </select>
          </Field>
          <Field label="Item condition" htmlFor="rt-cond">
            <select id="rt-cond" className="field" value={f.product_condition} onChange={set('product_condition')}>
              {(opts?.conditions || ['Unopened', 'Opened – like new', 'Used', 'Damaged']).map((r) => <option key={r}>{r}</option>)}
            </select>
          </Field>
          <Field label="Description" htmlFor="rt-desc" required>
            <textarea id="rt-desc" className={`field min-h-[100px] ${tried && f.reason.trim().length < 15 ? 'border-danger' : ''}`} maxLength={2000} placeholder="What is wrong with the item? When did it start?" value={f.reason} onChange={set('reason')} />
          </Field>
          <div><p className="mb-1.5 text-sm font-medium">Photos <span className="text-danger">*</span></p><PhotoPicker value={photos} onChange={setPhotos} max={4} invalid={tried && !photos.length} /></div>
          <Err>{err}</Err>
        </div>
      )}
    </Modal>
  );
}

/**
 * The buttons a customer sees for an order (driven by `order.actions` from the API) + their dialogs.
 * Used on My Purchases cards and the order detail page.
 */
export default function OrderActions({ order, onChange, onReturnCreated, details = true, className = '' }) {
  const { showToast } = useToast();
  const confirm = useConfirm();
  const [modal, setModal] = useState(null);
  const [busy, setBusy] = useState(false);
  const a = order.actions || {};
  const receive = async () => {
    const ok = await confirm({
      title: 'Confirm order received?',
      message: `${order.delivery_method === 'pickup' ? 'Only confirm once you have picked up the items.' : 'Only confirm once you have the items in hand.'} Your ${order.return_window_days || 7}-day return/refund period starts when you confirm, and you can then rate the products.`,
      confirmText: 'Yes, I received it',
    });
    if (!ok) return;
    setBusy(true);
    try {
      const d = await OrdersAPI.receive(order.order_number);
      onChange(d.order);
      showToast(d.message, true, 'Order received');
    } catch (e) {
      showToast(e.message, false);
    } finally {
      setBusy(false);
    }
  };
  const btn = 'btn h-9 px-4 text-sm';
  const hasOpenReturn = (order.returns || []).some((r) => OPEN_RETURN.includes(r.status));
  return (
    <div className={`flex flex-wrap items-center justify-end gap-2 ${className}`}>
      {a.pay && <button type="button" onClick={() => setModal('pay')} className={`${btn} btn-accent`}><CreditCardIcon className="h-4 w-4" /> Pay now</button>}
      {a.receive && <button type="button" onClick={receive} disabled={busy} className={`${btn} btn-accent`}><BoxIcon className="h-4 w-4" /> {busy ? 'Updating…' : 'Order received'}</button>}
      {a.review && <button type="button" onClick={() => setModal('review')} className={`${btn} btn-accent`}><StarIcon className="h-4 w-4" /> Rate</button>}
      {a.track && <button type="button" onClick={() => setModal('track')} className={`${btn} btn-secondary`}><TruckIcon className="h-4 w-4" /> Track order</button>}
      {a.return && <button type="button" onClick={() => setModal('return')} className={`${btn} btn-secondary`}><ReturnIcon className="h-4 w-4" /> Return / refund</button>}
      {hasOpenReturn && <Link to="/account/orders?tab=returns" className={`${btn} btn-secondary`}><CheckBadgeIcon className="h-4 w-4" /> View return</Link>}
      {a.cancel && <button type="button" onClick={() => setModal('cancel')} className={`${btn} btn-danger-outline`}><CloseIcon className="h-4 w-4" /> {a.cancel === 'request' ? 'Request cancellation' : 'Cancel order'}</button>}
      {details && <Link to={`/orders/${encodeURIComponent(order.order_number)}`} className={`${btn} btn-secondary`}>View details</Link>}

      {modal === 'pay' && <PayModal order={order} onClose={() => setModal(null)} onDone={onChange} />}
      {modal === 'cancel' && <CancelModal order={order} onClose={() => setModal(null)} onDone={onChange} />}
      {modal === 'review' && <ReviewModal order={order} onClose={() => setModal(null)} onDone={onChange} />}
      {modal === 'return' && <ReturnModal order={order} onClose={() => setModal(null)} onDone={() => (onReturnCreated ? onReturnCreated() : OrdersAPI.show(order.order_number).then(onChange))} />}
      {modal === 'track' && (
        <Modal open onClose={() => setModal(null)} title={`Tracking · ${order.order_number}`} size="max-w-2xl">
          <TrackingTimeline order={order} />
        </Modal>
      )}
    </div>
  );
}

export { ItemLine };
