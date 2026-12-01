import { useCallback, useEffect, useRef, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { AdminAPI } from '../../lib/api';
import { useLoad } from '../../lib/useLoad';
import { useToast } from '../../context/ToastContext';
import { useConfirm } from '../../context/ConfirmContext';
import { imgSrc } from '../../lib/format';
import { PAY_LABEL, REFUND_METHODS, OPEN_REFUND, SELLER_CANCEL_REASONS, COURIERS, stepLabel, fmtDate, timeLeft } from '../../lib/orderStatus';
import { PaymentRecords, RefundRecords } from '../../components/MoneyRecords';
import OrderTimeline, { TrackingTimeline, StatusBadge, PaymentBadge, ReturnBadge, ActivityLog } from '../../components/OrderTimeline';
import { PageTitle, Toolbar, SearchBox, Select, Table, td, Pager, Loading, Modal, money } from '../ui';
import { StoreIcon, TruckIcon, CloseIcon, CheckIcon, AlertIcon, BoxIcon, ClockIcon, ReturnIcon, OrdersIcon, CheckBadgeIcon } from '../../components/Icons';
import { orderEta } from '../../lib/orderEta';

const manilaDay = (d) => new Date(d).toLocaleDateString('en-CA', { timeZone: 'Asia/Manila' });

/** Promised delivery for open orders – same-day orders due today stand out, missed promises turn red. */
function EtaChip({ o }) {
  const e = orderEta(o);
  if (!e || e.courier) return null;
  const tone = e.late ? 'bg-danger-soft text-danger' : e.same_day ? 'bg-primary-soft text-primary-ink' : 'bg-raised text-muted';
  return (
    <span className={`mt-1 inline-flex whitespace-nowrap rounded px-1.5 py-px text-[11px] font-semibold ${tone}`} title={e.preview ? 'Not paid yet – promise if paid now' : 'Promised to the customer at checkout'}>
      {e.late ? 'Overdue · ' : ''}{e.service}{e.preview ? ' (unpaid)' : ''} · {e.text.replace(/^Ready /, '')}
    </span>
  );
}

/* 7 sections of the seller workflow (server: ADMIN_SECTIONS + returns). */
const SECTIONS = [
  ['new', 'New', 'Pending confirmation', ClockIcon],
  ['preparing', 'Preparing', 'Packing in progress', BoxIcon],
  ['ready', 'Ready to ship', 'Waiting for handover', OrdersIcon],
  ['shipping', 'Shipped', 'In transit / out for delivery', TruckIcon],
  ['delivered', 'Delivered', 'Delivered & completed', CheckBadgeIcon],
  ['cancelled', 'Cancelled', 'Cancelled orders', CloseIcon],
];
const FLAGS = [
  ['awaiting_payment', 'Awaiting payment', { payment: 'unpaid', section: 'new' }],
  ['verifying', 'Verify payment', { payment: 'verifying', section: 'new' }],
  ['cancel_requests', 'Cancel requests', { flag: 'cancel_request' }],
  ['refunds_pending', 'Refunds to process', { flag: 'refunds' }],
  ['cod_to_collect', 'COD to confirm', { flag: 'cod_collect' }],
];
const cleared = (o) => o.payment_method === 'cod' || o.payment_status === 'paid';
const openRefunds = (o) => (o.refunds || []).filter((r) => OPEN_REFUND.includes(r.status));
/** <input type="datetime-local"> value for "now" in the browser's timezone. */
const localNow = () => { const d = new Date(); d.setMinutes(d.getMinutes() - d.getTimezoneOffset()); return d.toISOString().slice(0, 16); };
const toIso = (v) => (v ? new Date(v).toISOString() : undefined);

/** The one thing the seller should do next (row button label + tone). */
function nextStep(o) {
  if (o.cancel_request?.status === 'pending') return ['Review cancel request', 'danger'];
  if (openRefunds(o).length) return ['Process refund', 'danger'];
  if (o.payment_status === 'cod_pending' && ['delivered', 'completed'].includes(o.status)) return ['Confirm COD collected', 'accent'];
  switch (o.status) {
    case 'pending':
      if (o.payment_status === 'verifying') return ['Verify payment', 'accent'];
      if (!cleared(o)) return ['Awaiting payment', 'muted'];
      return o.stock && !o.stock.ok ? ['Insufficient stock', 'danger'] : ['Confirm order', 'accent'];
    case 'preparing':
      return o.preparation?.inventory_verified_at && o.preparation?.packed_at ? ['Mark ready to ship', 'accent'] : ['Update preparation', 'accent'];
    case 'ready_to_ship':
      if (o.delivery_method === 'pickup') return ['Mark picked up', 'accent'];
      return o.shipment?.tracking_number ? ['Mark as shipped', 'accent'] : ['Arrange shipment', 'accent'];
    case 'shipped':
    case 'in_transit':
    case 'out_for_delivery':
      return ['Update tracking', 'accent'];
    default:
      return ['View', 'muted'];
  }
}
const BTN_TONE = { accent: 'btn-accent', danger: 'btn-danger-outline', muted: 'btn-secondary' };

export default function Orders() {
  const [params, setParams] = useSearchParams();
  const section = params.get('section') || '';
  const method = params.get('method') || '';
  const payment = params.get('payment') || '';
  const flag = params.get('flag') || '';
  const page = Number(params.get('page')) || 1;
  const [search, setSearch] = useState(params.get('search') || '');
  const [debounced, setDebounced] = useState(search);
  const [openId, setOpenId] = useState(params.get('order') || null);

  useEffect(() => {
    const t = setTimeout(() => setDebounced(search.trim()), 300);
    return () => clearTimeout(t);
  }, [search]);
  const { data, error, reload } = useLoad(() => AdminAPI.orders({ section, method, payment, flag, search: debounced, page }), [section, method, payment, flag, debounced, page], { admin: true });
  // Deep links from notifications / dashboard: /admin/orders?search=HX-… opens that order.
  const urlSearch = params.get('search') || '';
  const autoOpened = useRef('');
  useEffect(() => {
    setSearch(urlSearch);
    setDebounced(urlSearch);
  }, [urlSearch]);
  useEffect(() => {
    if (urlSearch && data?.orders.length === 1 && debounced === urlSearch && autoOpened.current !== urlSearch) {
      autoOpened.current = urlSearch;
      setOpenId(data.orders[0].id);
    }
  }, [data, urlSearch, debounced]);
  const setParam = (patch, reset = false) => {
    const n = reset ? new URLSearchParams() : new URLSearchParams(params);
    Object.entries(patch).forEach(([k, v]) => (v ? n.set(k, v) : n.delete(k)));
    if (!('page' in patch)) n.delete('page');
    n.delete('order');
    setParams(n, { replace: true });
  };
  const c = data?.counts || {};
  const f = data?.flags || {};
  const sectionMeta = SECTIONS.find((s) => s[0] === section);

  return (
    <>
      <PageTitle title="Orders" text="Confirm → prepare → ship → deliver. Every step is validated, logged and sent to the customer." />

      <div className="mb-4 grid grid-cols-2 gap-2 sm:grid-cols-4 xl:grid-cols-8">
        <SectionCard active={!section} onClick={() => setParam({ section: '' }, true)} icon={OrdersIcon} label="All orders" value={c.all} />
        {SECTIONS.map(([k, label, hint, Icon]) => (
          <SectionCard key={k} active={section === k} onClick={() => setParam({ section: k }, true)} icon={Icon} label={label} hint={hint} value={c[k]} urgent={k === 'new' && c.new > 0} />
        ))}
        <Link to="/admin/returns" className="card group flex flex-col gap-1 p-3 transition-colors hover:border-accent-soft-line">
          <span className="flex items-center justify-between"><ReturnIcon className="h-4 w-4 text-muted group-hover:text-accent-ink" /><span className="font-display text-xl font-semibold">{c.returns ?? '–'}</span></span>
          <span className="text-xs font-medium text-muted group-hover:text-fg">Returns & refunds</span>
        </Link>
      </div>

      {data && FLAGS.some(([k]) => f[k] > 0) && (
        <div className="mb-4 flex flex-wrap items-center gap-2" aria-label="Needs attention">
          <span className="text-xs font-semibold uppercase tracking-wide text-muted">Needs attention</span>
          {FLAGS.filter(([k]) => f[k] > 0).map(([k, label, patch]) => {
            const active = Object.entries(patch).every(([pk, pv]) => params.get(pk) === pv);
            return (
              <button key={k} type="button" onClick={() => setParam(active ? {} : patch, true)} aria-pressed={active} className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-semibold transition-colors ${active ? 'border-accent bg-accent text-on-accent' : 'border-accent-soft-line bg-accent-soft text-accent-ink hover:border-accent'}`}>
                <AlertIcon className="h-3.5 w-3.5" /> {label} <span className="rounded-full bg-surface/70 px-1.5 text-fg">{f[k]}</span>
              </button>
            );
          })}
        </div>
      )}

      <Toolbar>
        <SearchBox value={search} onChange={(v) => { setSearch(v); if (page !== 1) setParam({ page: '' }); }} placeholder="Order no., customer, phone or tracking no." />
        <Select label="Payment" value={payment} onChange={(v) => setParam({ payment: v })}>
          <option value="">All payments</option>
          <option value="awaiting">Awaiting payment / verification</option>
          <option value="cleared">Cleared (paid or COD)</option>
          <option value="cod_pending">COD – collect on delivery</option>
          <option value="paid">Paid</option>
          <option value="failed">Payment failed</option>
          <option value="partially_refunded">Partially refunded</option>
          <option value="refunded">Refunded</option>
        </Select>
        <Select label="Fulfilment" value={method} onChange={(v) => setParam({ method: v })}>
          <option value="">Delivery & pick-up</option><option value="delivery">Delivery</option><option value="pickup">Store pick-up</option>
        </Select>
        {data && <span className="text-sm text-muted md:ml-auto">{data.total} order{data.total !== 1 ? 's' : ''}{sectionMeta ? ` · ${sectionMeta[2]}` : ''}</span>}
      </Toolbar>

      {error && !data ? <p className="card p-8 text-center text-sm text-danger">{error}</p> : !data ? <Loading /> : (
        <>
          <Table head={['Order', 'Customer', 'Items', 'Payment', { label: 'Total', className: 'text-right' }, 'Status', { label: 'Next step', className: 'text-right' }]} empty={data.orders.length === 0 && 'No orders here. 🎉'}>
            {data.orders.map((o) => {
              const [label, tone] = nextStep(o);
              const qty = o.items.reduce((n, i) => n + i.quantity, 0);
              return (
                <tr key={o.id} className="hover:bg-subtle/60">
                  <td className={td}>
                    <button type="button" onClick={() => setOpenId(o.id)} className="font-mono font-semibold hover:text-accent-ink">{o.order_number}</button>
                    <p className="whitespace-nowrap text-xs text-muted">{fmtDate(o.created_at)}</p>
                    <EtaChip o={o} />
                  </td>
                  <td className={td}><p className="whitespace-nowrap font-medium">{o.customer_name}</p><p className="text-xs text-muted">{o.customer_phone || o.customer_email}</p></td>
                  <td className={td}>
                    <div className="flex items-center gap-2">
                      <span className="media-thumb h-9 w-9 shrink-0 p-0.5"><img src={imgSrc(o.items[0])} alt="" /></span>
                      <span className="min-w-0">
                        <span className="line-clamp-1 max-w-[220px] text-sm">{o.items[0]?.product_name}</span>
                        <span className="flex items-center gap-1 text-xs text-muted">{qty} item{qty === 1 ? '' : 's'}{o.items.length > 1 ? ` · +${o.items.length - 1} more` : ''} · {o.delivery_method === 'pickup' ? <><StoreIcon className="h-3 w-3" /> Pick-up</> : <><TruckIcon className="h-3 w-3" /> Delivery</>}</span>
                      </span>
                    </div>
                  </td>
                  <td className={td}><p className="whitespace-nowrap text-xs text-muted">{PAY_LABEL[o.payment_method]}</p><PaymentBadge order={o} /></td>
                  <td className={`${td} text-right font-medium`}>{money(o.total)}</td>
                  <td className={td}>
                    <div className="flex flex-col items-start gap-1">
                      <StatusBadge status={o.status} method={o.delivery_method} />
                      {o.cancel_request?.status === 'pending' && <span className="text-[11px] font-semibold text-danger">Cancel requested</span>}
                      {o.stock && !o.stock.ok && <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-danger"><AlertIcon className="h-3 w-3" /> Low stock</span>}
                      {o.status === 'pending' && o.payment_status === 'unpaid' && o.payment_deadline && <span className="text-[11px] text-muted">{timeLeft(o.payment_deadline)}</span>}
                    </div>
                  </td>
                  <td className={`${td} text-right`}>
                    <button type="button" onClick={() => setOpenId(o.id)} className={`btn h-8 whitespace-nowrap px-3 text-xs ${BTN_TONE[tone]}`}>{label}</button>
                  </td>
                </tr>
              );
            })}
          </Table>
          <Pager page={data.page} pages={data.pages} onPage={(p) => setParam({ page: String(p) })} />
        </>
      )}
      {openId && <OrderPanel id={openId} onClose={() => setOpenId(null)} onChanged={reload} />}
    </>
  );
}

function SectionCard({ active, onClick, icon: Icon, label, hint, value, urgent }) {
  return (
    <button type="button" onClick={onClick} aria-pressed={active} title={hint} className={`card flex flex-col gap-1 p-3 text-left transition-colors ${active ? 'border-accent bg-accent-soft' : 'hover:border-accent-soft-line'}`}>
      <span className="flex items-center justify-between">
        <Icon className={`h-4 w-4 ${active ? 'text-accent-ink' : 'text-muted'}`} />
        <span className={`font-display text-xl font-semibold ${urgent ? 'text-accent-ink' : ''}`}>{value ?? '–'}</span>
      </span>
      <span className={`text-xs font-medium ${active ? 'text-accent-ink' : 'text-muted'}`}>{label}</span>
    </button>
  );
}

/* ═════════════════ Order panel (slide-over) ═════════════════ */
const Row = ({ k, v }) => (
  <div className="flex justify-between gap-4 py-1"><span className="shrink-0 text-muted">{k}</span><span className="min-w-0 break-words text-right">{v}</span></div>
);
const Box = ({ title, children, tone = '', actions }) => (
  <section className={`rounded-xl border p-4 ${tone || 'border-line bg-surface'}`}>
    {(title || actions) && <div className="mb-3 flex items-center justify-between gap-2"><h3 className="text-sm font-semibold">{title}</h3>{actions}</div>}
    {children}
  </section>
);

function OrderPanel({ id, onClose, onChanged }) {
  const { showToast } = useToast();
  const confirm = useConfirm();
  const [o, setO] = useState(null);
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState('');
  const [modal, setModal] = useState(null);

  useEffect(() => {
    AdminAPI.order(id).then(setO).catch((e) => setErr(e.message));
  }, [id]);
  useEffect(() => {
    const onKey = (e) => {
      if (e.key === 'Escape' && !modal) onClose();
    };
    window.addEventListener('keydown', onKey);
    document.body.style.overflow = 'hidden';
    return () => {
      window.removeEventListener('keydown', onKey);
      document.body.style.overflow = '';
    };
  }, [onClose, modal]);

  /** Run one lifecycle action; server validates the transition (409/422 → toast). */
  const act = useCallback(
    async (action, body = {}, { ask } = {}) => {
      if (ask && !(await confirm(ask))) return false;
      setBusy(action);
      try {
        const d = await AdminAPI.orderAction(id, action, body);
        setO(d.order);
        showToast(d.message, true);
        onChanged();
        return true;
      } catch (e) {
        showToast(e.message, false);
        return false;
      } finally {
        setBusy('');
      }
    },
    [id, confirm, showToast, onChanged]
  );

  return (
    <div className="fixed inset-0 z-[70] flex justify-end bg-overlay" onMouseDown={onClose}>
      <aside role="dialog" aria-modal="true" aria-label="Order details" className="flex h-full w-full max-w-3xl flex-col border-l border-line bg-canvas shadow-float" onMouseDown={(e) => e.stopPropagation()}>
        <header className="flex items-start justify-between gap-3 border-b border-line bg-surface px-5 py-4">
          <div className="min-w-0">
            <p className="text-xs text-muted">Order</p>
            <h2 className="font-mono text-lg font-semibold">{o?.order_number || '…'}</h2>
            {o && <div className="mt-1.5 flex flex-wrap gap-1.5"><StatusBadge status={o.status} method={o.delivery_method} /><PaymentBadge order={o} />{openRefunds(o).length > 0 && <span className="rounded-full bg-warning/15 px-2.5 py-0.5 text-xs font-semibold text-warning">{openRefunds(o).length} open refund{openRefunds(o).length > 1 ? 's' : ''}</span>}</div>}
          </div>
          <button type="button" onClick={onClose} className="rounded-lg p-1.5 text-muted hover:bg-raised hover:text-fg" aria-label="Close"><CloseIcon className="h-5 w-5" /></button>
        </header>
        <div className="flex-1 space-y-4 overflow-y-auto p-5">
          {err ? <p className="text-sm text-danger">{err}</p> : !o ? <Loading /> : (
            <>
              <NextStep o={o} act={act} busy={busy} open={setModal} />
              {openRefunds(o).length > 0 && <RefundsBox o={o} act={act} busy={busy} open={setModal} />}
              <Box><OrderTimeline order={o} /></Box>
              <ItemsBox o={o} />
              <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
                <Box title="Customer & delivery">
                  <div className="text-sm">
                    <Row k="Name" v={o.customer_name} />
                    <Row k="Phone" v={o.customer_phone || '—'} />
                    <Row k="Email" v={o.customer_email} />
                    <Row k="Fulfilment" v={o.delivery_method === 'pickup' ? 'Store pick-up' : 'Delivery'} />
                    {o.delivery_method !== 'pickup' && <Row k="Address" v={[o.delivery_address, o.delivery_city, o.delivery_province, o.delivery_zip].filter(Boolean).join(', ')} />}
                    {o.preferred_delivery_time && <Row k="Preferred time" v={o.preferred_delivery_time} />}
                    {orderEta(o) && <Row k={o.delivery_method === 'pickup' ? 'Promised pick-up' : 'Promised delivery'} v={(() => { const e = orderEta(o); return `${e.preview ? 'If paid now: ' : ''}${e.text} · ${e.service}${e.late ? ' · OVERDUE' : ''}`; })()} />}
                    {o.delivery_notes && <Row k="Notes" v={o.delivery_notes} />}
                    {o.gift_note && <Row k="Gift note" v={`“${o.gift_note}”`} />}
                  </div>
                </Box>
                <Box title="Payment">
                  <div className="text-sm">
                    <Row k="Method" v={PAY_LABEL[o.payment_method]} />
                    <Row k="Status" v={<PaymentBadge order={o} />} />
                    {o.payment_account && <Row k="Customer account" v={<span className="font-mono">{o.payment_account}</span>} />}
                    {o.status === 'pending' && ['unpaid', 'failed'].includes(o.payment_status) && o.payment_deadline && <Row k="Pay by" v={`${fmtDate(o.payment_deadline)} (${timeLeft(o.payment_deadline)})`} />}
                    {o.payment_note && <Row k="Note" v={o.payment_note} />}
                    <hr className="my-2 border-line" />
                    <Row k="Subtotal" v={money(o.subtotal)} />
                    <Row k="Shipping" v={o.delivery_fee ? money(o.delivery_fee) : 'Free'} />
                    {o.discount > 0 && <Row k={`Voucher (${o.promo_code})`} v={`−${money(o.discount)}`} />}
                    <Row k="Total" v={<strong className="text-accent-ink">{money(o.total)}</strong>} />
                  </div>
                </Box>
              </div>
              <Box title={`Payment records (${(o.payments || []).length})`}>
                <PaymentRecords payments={o.payments} admin empty={<p className="text-sm text-muted">No payment submitted yet.</p>} />
                <p className="mt-2 text-[11px] text-muted">No payment gateway is connected: payments are verified manually against the store accounts. Records marked <b>SIMULATED</b> come from the demo simulator and involve no real money.</p>
              </Box>
              {(o.shipment?.tracking_number || o.tracking_events?.length > 0) && <Box title="Shipping & tracking"><TrackingTimeline order={o} /></Box>}
              {o.status === 'cancelled' && (
                <Box title="Cancellation" tone="border-danger/30 bg-danger-soft">
                  <div className="text-sm">
                    <Row k="Reason" v={o.cancellation_reason} />
                    <Row k="Cancelled by" v={`${o.cancelled_by === 'seller' ? 'Seller' : o.cancelled_by === 'system' ? 'System (unpaid)' : 'Customer'}${o.cancelled_by_name ? ` · ${o.cancelled_by_name}` : ''}`} />
                    <Row k="Date" v={fmtDate(o.cancelled_at)} />
                    <Row k="Inventory" v={o.inventory_status === 'released' ? 'Restored to stock' : o.inventory_status === 'none' ? 'Never reserved' : o.inventory_status} />
                  </div>
                </Box>
              )}
              {!openRefunds(o).length && (o.refunds?.length > 0 || o.refundable > 0) && <RefundsBox o={o} act={act} busy={busy} open={setModal} />}
              {o.status === 'delivered' || o.status === 'completed' ? (
                <Box title="Delivery">
                  <div className="text-sm">
                    <Row k={o.delivery_method === 'pickup' ? 'Picked up' : 'Delivered'} v={fmtDate(o.delivered_at)} />
                    <Row k="Confirmed by" v={{ courier: 'Manual tracking update', customer: 'Customer', pickup: 'Store (pick-up)' }[o.delivered_by] || '—'} />
                    {o.status === 'delivered' && o.auto_confirm_at && <Row k="Auto-confirms" v={fmtDate(o.auto_confirm_at)} />}
                    {(o.received_at || o.completed_at) && <Row k="Received (confirmed)" v={`${fmtDate(o.received_at || o.completed_at)}${o.received_by === 'auto' ? ' · automatic' : o.received_by === 'customer' ? ' · by customer' : o.received_by === 'store' ? ' · by store (picked up & paid)' : ''}`} />}
                    {o.return_deadline && <Row k="Return/refund until" v={`${fmtDate(o.return_deadline)}${new Date(o.return_deadline) < new Date() ? ' · closed' : ''}`} />}
                    <Row k="Reviewed" v={`${(o.reviewed_product_ids || []).length} of ${o.items.length} item(s)`} />
                    {(o.returns || []).map((r) => <Row key={r.id} k={r.request_number} v={<Link to="/admin/returns" className="inline-flex"><ReturnBadge status={r.status} /></Link>} />)}
                  </div>
                </Box>
              ) : null}
              <Box title="Status history & transactions"><ActivityLog order={o} admin /></Box>
            </>
          )}
        </div>
      </aside>
      {modal && o && <ActionModal kind={modal} o={o} onClose={() => setModal(null)} act={act} busy={busy} />}
    </div>
  );
}

/** Refund records of the order + the actions allowed in each refund's state. */
function RefundsBox({ o, act, busy, open }) {
  const list = o.refunds || [];
  const b = (r, kind, label, cls = 'btn-secondary', direct) => (
    <button key={kind} type="button" disabled={Boolean(busy)} onClick={() => (direct ? direct() : open({ kind, refund: r }))} className={`btn h-8 px-3 text-xs ${cls}`}>{label}</button>
  );
  const actions = (r) => {
    const btns = [];
    if (r.status === 'requested') btns.push(b(r, 'review', 'Start review', 'btn-secondary', () => act('refund', { action: 'review', refund_id: r.id })));
    if (['requested', 'under_review'].includes(r.status)) btns.push(b(r, 'approve', 'Approve', 'btn-accent', () => act('refund', { action: 'approve', refund_id: r.id }, { ask: { title: `Approve ${r.refund_number}?`, message: `${money(r.amount)} will be refunded to the customer.`, confirmText: 'Approve' } })));
    if (['approved', 'failed'].includes(r.status)) btns.push(b(r, 'rf-process', r.status === 'failed' ? 'Retry transfer' : 'Start transfer', 'btn-accent'));
    if (r.status === 'processing') btns.push(b(r, 'rf-complete', 'Complete', 'btn-accent'), b(r, 'rf-fail', 'Transfer failed', 'btn-danger-outline'));
    if (['requested', 'under_review', 'approved'].includes(r.status) && r.source !== 'return') btns.push(b(r, 'rf-reject', 'Reject', 'btn-danger-outline'));
    if (r.source === 'return' && OPEN_REFUND.includes(r.status)) btns.push(<Link key="ret" to="/admin/returns" className="btn btn-secondary h-8 px-3 text-xs">Open return</Link>);
    return btns.length ? <div className="mt-2.5 flex flex-wrap gap-2 border-t border-line pt-2.5">{btns}</div> : null;
  };
  const open_ = list.filter((r) => OPEN_REFUND.includes(r.status));
  return (
    <Box
      title={`Refunds${list.length ? ` (${list.length})` : ''}`}
      tone={open_.length ? 'border-warning/40 bg-warning/5' : ''}
      actions={o.refundable > 0 && <button type="button" onClick={() => open('rf-create')} disabled={Boolean(busy)} className="text-xs font-semibold text-accent-ink hover:underline">+ Partial refund</button>}
    >
      {list.length ? <RefundRecords refunds={list} admin actions={actions} /> : <p className="text-sm text-muted">No refunds. {money(o.refundable)} of the payment can be refunded.</p>}
      {o.refundable !== undefined && list.length > 0 && <p className="mt-2 text-[11px] text-muted">Still refundable: {money(o.refundable)} · refunds can never exceed the amount paid.</p>}
    </Box>
  );
}

/** Items + live stock availability (blocks confirmation when short). */
function ItemsBox({ o }) {
  const stock = o.status === 'cancelled' ? null : o.stock; // stock was released – live availability is irrelevant
  const byKey = Object.fromEntries((stock?.items || []).map((s) => [String(s.product_id), s]));
  const moves = o.stock_movements || [];
  return (
    <Box title={`Items (${o.items.reduce((n, i) => n + i.quantity, 0)})`} actions={stock && (stock.held ? <span className="text-xs font-medium text-success">Stock {o.inventory_status === 'committed' ? 'deducted' : 'reserved'} for this order</span> : stock.ok ? <span className="text-xs font-medium text-success">All items in stock</span> : <span className="inline-flex items-center gap-1 text-xs font-semibold text-danger"><AlertIcon className="h-3.5 w-3.5" /> Insufficient stock</span>)}>
      <ul className="divide-y divide-line text-sm">
        {o.items.map((it, idx) => {
          const s = byKey[String(it.product_id)];
          return (
            <li key={`${it.product_id}:${idx}`} className="flex items-center gap-3 py-2.5">
              <span className="media-thumb h-11 w-11 shrink-0 p-1"><img src={imgSrc(it)} alt="" /></span>
              <div className="min-w-0 flex-1">
                <p className="line-clamp-1 font-medium">{it.product_name}</p>
                <p className="text-xs text-muted">{it.quantity} × {money(it.price)}</p>
                {s && !s.reserved && <p className={`text-xs font-medium ${s.ok ? 'text-success' : 'text-danger'}`}>{s.ok ? `Available: ${s.stock}` : `Only ${s.stock} available – needs ${s.needed}`}</p>}
              </div>
              <span className="font-medium">{money(it.line_total ?? it.quantity * it.price)}</span>
            </li>
          );
        })}
      </ul>
      <p className="mt-1 text-[11px] text-muted">Prices and names are a snapshot taken at checkout – later product edits don’t change this order.</p>
      {moves.length > 0 && (
        <details className="mt-3 border-t border-line pt-3 text-xs">
          <summary className="cursor-pointer font-medium text-muted hover:text-fg">Stock movements for this order ({moves.length})</summary>
          <ul className="mt-2 space-y-1">
            {moves.map((m) => (
              <li key={m.id} className="flex flex-wrap gap-x-2">
                <span className={`w-10 text-right font-semibold ${m.quantity > 0 ? 'text-success' : 'text-danger'}`}>{m.quantity > 0 ? `+${m.quantity}` : m.quantity}</span>
                <span className="font-medium capitalize">{m.type.replace('_', ' ')}</span>
                <span className="text-muted">{m.product_name} · balance {m.balance_after ?? '—'} · {fmtDate(m.at)} · {m.actor_name || m.actor_type}</span>
              </li>
            ))}
          </ul>
        </details>
      )}
    </Box>
  );
}

/** Context-aware action area: what can be done in the current state. */
function NextStep({ o, act, busy, open }) {
  const pickup = o.delivery_method === 'pickup';
  const canCancel = ['pending', 'preparing', 'ready_to_ship'].includes(o.status);
  const b = (key, label, onClick, cls = 'btn-accent', disabled = false) => (
    <button type="button" onClick={onClick} disabled={Boolean(busy) || disabled} className={`btn h-9 px-4 text-sm ${cls}`}>{busy === key ? 'Saving…' : label}</button>
  );
  const blocks = [];

  if (o.cancel_request?.status === 'pending')
    blocks.push(
      <Box key="cr" title="Customer requested cancellation" tone="border-danger/30 bg-danger-soft">
        <p className="mb-3 text-sm">“{o.cancel_request.reason}” · {fmtDate(o.cancel_request.requested_at)}</p>
        <div className="flex flex-wrap gap-2">
          {b('cancel-request', 'Approve & cancel', () => open('cr-approve'), 'bg-danger text-white hover:opacity-90')}
          {b('cancel-request', 'Decline', () => open('cr-decline'), 'btn-secondary')}
        </div>
      </Box>
    );

  if (o.payment_method === 'cod' && o.payment_status === 'cod_pending' && ['delivered', 'completed'].includes(o.status))
    blocks.push(
      <Box key="cod" title={`Confirm COD collection · ${money(o.total)}`} tone="border-accent-soft-line bg-accent-soft">
        <p className="mb-3 text-sm">The order was {o.delivery_method === 'pickup' ? 'picked up' : 'delivered'} but the cash has not been confirmed. Mark it collected once the rider’s remittance (or the counter cash) is in hand – only then is the order <b>Paid</b>.{o.delivery_method === 'pickup' && o.status === 'delivered' ? ' The pick-up order is then completed and counted in revenue.' : ''}</p>
        {b('cod', 'Confirm cash collected', () => open('cod'))}
      </Box>
    );

  const pendingPay = (o.payments || []).find((p) => p.status === 'pending');
  let main = null;
  if (o.status === 'pending') {
    if (o.payment_status === 'verifying')
      main = (
        <Box title="Verify payment" tone="border-accent-soft-line bg-accent-soft">
          {pendingPay?.simulated && <p className="mb-2 rounded-lg border border-dashed border-warning px-3 py-2 text-xs text-warning"><b>SIMULATED payment</b> from the demo simulator – no money was moved. Approve it only for testing.</p>}
          <p className="mb-3 text-sm">Check your {PAY_LABEL[o.payment_method]} account for <b>{money(o.total)}</b> with reference <span className="font-mono font-semibold">{o.payment_reference}</span>{o.payment_account ? <> from <span className="font-mono">{o.payment_account}</span></> : null}.</p>
          <div className="flex flex-wrap gap-2">
            {b('payment', 'Payment received', () => act('payment', { decision: 'verify' }))}
            {b('payment', 'Not received', () => open('pay-reject'), 'btn-secondary')}
          </div>
        </Box>
      );
    else if (!cleared(o))
      main = (
        <Box title="Awaiting customer payment">
          <p className="text-sm text-muted">The order can be confirmed once the {PAY_LABEL[o.payment_method]} payment is verified. It is cancelled automatically {o.payment_deadline ? `on ${fmtDate(o.payment_deadline)} (${timeLeft(o.payment_deadline)})` : 'after the deadline'} if unpaid.</p>
        </Box>
      );
    else
      main = (
        <Box title="New order – confirm or reject" tone="border-accent-soft-line bg-accent-soft">
          {o.stock && !o.stock.ok ? (
            <p className="mb-3 flex items-start gap-2 text-sm text-danger"><AlertIcon className="mt-0.5 h-4 w-4 shrink-0" /> Not enough stock to fulfil this order. Restock the product(s) or reject the order with a reason.</p>
          ) : (
            <p className="mb-3 text-sm">{o.payment_method === 'cod' ? (o.delivery_method === 'pickup' ? 'Pay at store – collect ' + money(o.total) + ' when the customer picks it up.' : 'Cash on Delivery – collect ' + money(o.total) + ' on delivery.') : 'Payment verified.'} {o.stock?.held ? 'The stock is already reserved for this order.' : 'Confirming deducts the stock.'} The order moves to Preparing.</p>
          )}
          <div className="flex flex-wrap gap-2">
            <button type="button" onClick={() => act('confirm', {}, { ask: { title: `Confirm ${o.order_number}?`, message: 'The stock is committed to this order and the customer is notified that you are preparing it.', confirmText: 'Confirm order' } })} disabled={Boolean(busy) || (o.stock && !o.stock.ok)} className="btn btn-accent h-9 px-4 text-sm">
              <CheckIcon className="h-4 w-4" /> {busy === 'confirm' ? 'Saving…' : 'Confirm order'}
            </button>
            <button type="button" onClick={() => open('cancel')} disabled={Boolean(busy)} className="btn btn-danger-outline h-9 px-4 text-sm">
              <CloseIcon className="h-4 w-4" /> Reject order
            </button>
          </div>
        </Box>
      );
  } else if (o.status === 'preparing') {
    main = <PrepBox o={o} act={act} busy={busy} />;
  } else if (o.status === 'ready_to_ship') {
    main = pickup ? (
      <Box title="Ready for pick-up" tone="border-accent-soft-line bg-accent-soft">
        <p className="mb-3 text-sm">Hand the items over at the counter{o.payment_method === 'cod' ? ` and collect ${money(o.total)}` : ''}, then mark the order as picked up.</p>
        <div className="flex flex-wrap gap-2">
          {o.payment_method === 'cod'
            ? <>
                {b('tracking', 'Picked up & cash collected', () => act('tracking', { stage: 'delivered', note: 'Picked up at the store', cod_collected: true }, { ask: { title: 'Picked up and paid?', message: `Confirm the customer has the items and you received ${money(o.total)} in cash. The payment is recorded as collected by you, and the order is completed right away (counted in revenue) – the customer doesn’t need to confirm.`, confirmText: 'Confirm' } }))}
                {b('tracking', 'Picked up – cash not yet confirmed', () => act('tracking', { stage: 'delivered', note: 'Picked up at the store' }, { ask: { title: 'Mark as picked up?', message: 'The payment stays pending. The order is completed (and counted in revenue) once you confirm the cash collection.', confirmText: 'Picked up' } }), 'btn-secondary')}
              </>
            : b('tracking', 'Mark as picked up', () => act('tracking', { stage: 'delivered', note: 'Picked up at the store' }, { ask: { title: 'Mark as picked up?', message: o.payment_status === 'paid' ? 'Only do this once the customer has the items. The order is already paid, so it is completed right away (counted in revenue) – the customer doesn’t need to confirm.' : 'Only do this once the customer has the items.', confirmText: 'Picked up' } }))}
        </div>
      </Box>
    ) : (
      <Box title="Ready to ship" tone="border-accent-soft-line bg-accent-soft">
        {o.shipment?.tracking_number ? (
          <p className="mb-3 text-sm"><b>{o.shipment.courier}</b> · <span className="font-mono">{o.shipment.tracking_number}</span>{o.shipment.estimated_delivery ? ` · ETA ${fmtDate(o.shipment.estimated_delivery, false)}` : ''}. Mark as shipped only once the parcel is handed to the courier.</p>
        ) : (
          <p className="mb-3 text-sm">Book the courier, then enter the courier and tracking number.</p>
        )}
        <div className="flex flex-wrap gap-2">
          {b('shipment', o.shipment?.tracking_number ? 'Edit shipment' : 'Arrange shipment', () => open('shipment'), o.shipment?.tracking_number ? 'btn-secondary' : 'btn-accent')}
          {o.shipment?.tracking_number && b('ship', 'Handed to courier – mark shipped', () => open('ship'))}
        </div>
      </Box>
    );
  } else if (['shipped', 'in_transit', 'out_for_delivery'].includes(o.status)) {
    main = (
      <Box title={`${stepLabel(o.status)} – update tracking`} tone="border-accent-soft-line bg-accent-soft">
        <p className="mb-3 text-sm">
          {o.shipment?.courier} <span className="font-mono">{o.shipment?.tracking_number}</span> · Check the courier’s tracking page and post each new status here – the customer sees it on their tracking timeline.
          {' '}After you mark it delivered, the order stays in the customer’s <b>To Receive</b> tab until they tap “Order received” (confirmed automatically after 3 days).
        </p>
        <div className="flex flex-wrap items-center gap-2">
          {o.status === 'shipped' && b('tracking', 'Mark in transit', () => open('tracking:in_transit'), 'btn-secondary')}
          {o.status !== 'out_for_delivery' && b('tracking', 'Mark out for delivery', () => open('tracking:out_for_delivery'), o.status === 'in_transit' ? 'btn-accent' : 'btn-secondary')}
          {b('tracking', 'Mark delivered', () => open('tracking:delivered'), o.status === 'out_for_delivery' ? 'btn-accent' : 'btn-secondary')}
          {o.status === 'out_for_delivery' && b('tracking', 'Delivery failed – back in transit', () => open('tracking:in_transit'), 'btn-secondary')}
          <button type="button" onClick={() => open('shipment')} disabled={Boolean(busy)} className="ml-auto text-xs font-semibold text-accent-ink hover:underline">Edit courier / tracking no.</button>
        </div>
      </Box>
    );
  } else if (o.status === 'delivered') {
    main = (
      <Box title="Delivered – waiting for the customer’s confirmation">
        <p className="text-sm text-muted">
          The order is in the customer’s To Receive tab with an “Order received” button. {o.auto_confirm_at ? <>If they don’t confirm, it is confirmed automatically on <b className="text-fg">{fmtDate(o.auto_confirm_at)}</b> ({timeLeft(o.auto_confirm_at)}).</> : 'It is confirmed automatically 3 days after delivery.'} The 7-day return/refund period starts at confirmation.
        </p>
      </Box>
    );
  }

  return (
    <div className="space-y-3">
      {blocks}
      {main}
      {canCancel && o.cancel_request?.status !== 'pending' && !(o.status === 'pending' && cleared(o) && o.payment_status !== 'verifying') && (
        <div className="flex items-center justify-between gap-3 rounded-xl border border-danger/25 px-4 py-3">
          <p className="text-xs text-muted">{o.status === 'pending' ? 'Can’t accept this order? Reject it with a reason – the customer is notified and the stock is released.' : 'Need to stop this order? The customer is notified, stock is restored and any payment is refunded.'}</p>
          <button type="button" onClick={() => open('cancel')} disabled={Boolean(busy)} className="btn btn-danger-outline h-9 shrink-0 px-4 text-sm"><CloseIcon className="h-4 w-4" /> {o.status === 'pending' ? 'Reject order' : 'Cancel order'}</button>
        </div>
      )}
    </div>
  );
}

/** Preparing: inventory check + packed checklist → Ready to Ship. */
function PrepBox({ o, act, busy }) {
  const p = o.preparation || {};
  const [note, setNote] = useState(p.note || '');
  const toggle = (field, on) => act('preparation', { [field]: on });
  const both = p.inventory_verified_at && p.packed_at;
  const Item = ({ field, done, label, hint, disabled }) => (
    <label className={`flex cursor-pointer items-start gap-3 rounded-lg border px-3 py-2.5 ${done ? 'border-success/40 bg-success-soft' : 'border-line bg-surface'} ${disabled ? 'cursor-not-allowed opacity-60' : ''}`}>
      <input type="checkbox" className="mt-0.5 h-4 w-4 accent-[var(--hx-accent)]" checked={Boolean(done)} disabled={Boolean(busy) || disabled} onChange={(e) => toggle(field, e.target.checked)} />
      <span className="text-sm"><span className="font-medium">{label}</span><span className="block text-xs text-muted">{done ? `Done ${fmtDate(done)}` : hint}</span></span>
    </label>
  );
  return (
    <Box title="Preparation checklist" tone="border-accent-soft-line bg-accent-soft">
      <div className="space-y-2">
        <Item field="inventory_verified" done={p.inventory_verified_at} label="1. Inventory verified" hint="Items picked from the shelf and serial numbers checked." />
        <Item field="packed" done={p.packed_at} label="2. Packed" hint="Bubble-wrapped, sealed and labelled." disabled={!p.inventory_verified_at} />
      </div>
      <div className="mt-3 flex gap-2">
        <input className="field h-9 flex-1 text-sm" maxLength={200} placeholder="Progress note for the team (optional)" value={note} onChange={(e) => setNote(e.target.value)} aria-label="Preparation note" />
        <button type="button" onClick={() => act('preparation', { note })} disabled={Boolean(busy) || note === (p.note || '')} className="btn btn-secondary h-9 px-3 text-sm">Save note</button>
      </div>
      <div className="mt-3 flex justify-end">
        <button type="button" onClick={() => act('ready')} disabled={Boolean(busy) || !both} className="btn btn-accent h-9 px-4 text-sm" title={both ? '' : 'Complete the checklist first'}>
          <CheckIcon className="h-4 w-4" /> {busy === 'ready' ? 'Saving…' : o.delivery_method === 'pickup' ? 'Ready for pick-up' : 'Mark ready to ship'}
        </button>
      </div>
    </Box>
  );
}

/** Dialogs: reject/cancel, payment rejection, shipment, tracking update, cancel-request decision, refund reference. */
function ActionModal({ kind, o, onClose, act, busy }) {
  const tomorrow = new Date(Date.now() + 2 * 864e5).toISOString().slice(0, 10);
  const [f, setF] = useState({
    reason: '', other: '', note: '', reference: '',
    courier: COURIERS.includes(o.shipment?.courier) ? o.shipment.courier : o.shipment?.courier ? 'Other' : COURIERS[0],
    courierOther: COURIERS.includes(o.shipment?.courier) ? '' : o.shipment?.courier || '',
    tracking_number: /^\d{1,12}$/.test(o.shipment?.tracking_number || '') ? o.shipment.tracking_number : '',
    details: o.shipment?.details || '',
    // default = the date promised to the customer at checkout (same-day / next-day rule), if it hasn't passed
    estimated_delivery: o.shipment?.estimated_delivery ? String(o.shipment.estimated_delivery).slice(0, 10) : o.eta?.by && manilaDay(o.eta.by) >= manilaDay(Date.now()) ? manilaDay(o.eta.by) : tomorrow,
    stage: (typeof kind === 'string' && kind.split(':')[1]) || (o.status === 'shipped' ? 'in_transit' : o.status === 'in_transit' ? 'out_for_delivery' : 'delivered'),
    location: '',
    at: localNow(),
    cod_collected: false,
    amount: '',
    method: '',
    payout_account: o.payment_account || '',
    key: `adj-${Date.now().toString(36)}`, // one idempotency key per dialog → a double click can't create two refunds
  });
  const target = typeof kind === 'object' ? kind.refund : null; // { kind: 'rf-…', refund }
  const [k, presetStage] = String(typeof kind === 'object' ? kind.kind : kind).split(':'); // 'tracking:delivered' = one-step update
  const max = localNow();
  const [err, setErr] = useState('');
  const set = (k) => (e) => setF((x) => ({ ...x, [k]: e.target.value }));
  const paid = ['paid', 'verifying'].includes(o.payment_status) && o.payment_method !== 'cod';

  const CFG = {
    cancel: {
      title: o.status === 'pending' ? `Reject ${o.order_number}` : `Cancel ${o.order_number}`,
      cta: o.status === 'pending' ? 'Reject order' : 'Cancel order',
      danger: true,
      run: () => {
        const reason = f.reason === 'Other' ? f.other.trim() : f.reason;
        if (!reason || reason.length < 5) return setErr('A reason is required (shown to the customer).');
        return act('cancel', { reason });
      },
    },
    'pay-reject': {
      title: 'Payment not received',
      cta: 'Reject payment',
      danger: true,
      run: () => (f.note.trim().length < 5 ? setErr('Tell the customer what is wrong (at least 5 characters).') : act('payment', { decision: 'reject', note: f.note.trim() })),
    },
    shipment: {
      title: o.shipment?.tracking_number ? 'Edit shipment' : 'Arrange shipment',
      cta: 'Save shipment',
      run: () => {
        const courier = f.courier === 'Other' ? f.courierOther.trim() : f.courier;
        if (courier.length < 2) return setErr('Choose or enter the courier.');
        if (!/^\d{4,12}$/.test(f.tracking_number.trim())) return setErr('Enter the tracking number – numbers only, up to 12 digits.');
        return act('shipment', { courier, tracking_number: f.tracking_number.trim(), details: f.details, estimated_delivery: f.estimated_delivery });
      },
    },
    tracking: {
      title: presetStage ? { in_transit: o.status === 'out_for_delivery' ? 'Delivery failed – back in transit' : 'Mark in transit', out_for_delivery: 'Mark out for delivery', delivered: o.delivery_method === 'pickup' ? 'Mark picked up' : 'Mark delivered' }[presetStage] : 'Add tracking update',
      cta: f.stage === 'delivered' ? 'Mark delivered' : 'Post update',
      run: () => act('tracking', { stage: f.stage, location: f.location, note: f.note, at: toIso(f.at), ...(f.stage === 'delivered' && o.payment_method === 'cod' ? { cod_collected: f.cod_collected } : {}) }),
    },
    'cr-approve': {
      title: 'Approve cancellation',
      cta: 'Approve & cancel',
      danger: true,
      run: () => act('cancel-request', { decision: 'approve', note: f.note }),
    },
    'cr-decline': {
      title: 'Decline cancellation',
      cta: 'Decline request',
      run: () => (f.note.trim().length < 5 ? setErr('Explain why (at least 5 characters) – the customer will see this.') : act('cancel-request', { decision: 'decline', note: f.note.trim() })),
    },
    ship: {
      title: 'Mark as shipped',
      cta: 'Mark shipped',
      run: () => (!f.at ? setErr('Enter the date the parcel was handed over.') : act('ship', { shipped_at: toIso(f.at) })),
    },
    cod: {
      title: `Confirm COD collected · ${money(o.total)}`,
      cta: 'Confirm collected',
      run: () => (f.reference.trim() && !/^[A-Za-z0-9-]{4,40}$/.test(f.reference.trim()) ? setErr('The receipt / remittance number may only contain letters, digits and dashes.') : act('cod', { reference: f.reference.trim(), note: f.note.trim() })),
    },
    'rf-create': {
      title: 'Issue a partial refund',
      cta: 'Create refund',
      run: () => {
        const amt = Number(f.amount);
        if (!(amt > 0)) return setErr('Enter the amount to refund.');
        if (amt > (o.refundable || 0)) return setErr(`At most ${money(o.refundable)} can still be refunded.`);
        if (f.reason.trim().length < 5) return setErr('Give a reason (at least 5 characters) – the customer will see it.');
        return act('refund', { action: 'create', amount: amt, reason: f.reason.trim(), idempotency_key: f.key });
      },
    },
    'rf-process': {
      title: `Process refund · ${money(target?.amount)}`,
      cta: 'Mark as processing',
      run: () => act('refund', { action: 'process', refund_id: target.id, method: f.method || target.method, payout_account: f.payout_account.trim() }),
    },
    'rf-complete': {
      title: `Complete refund · ${money(target?.amount)}`,
      cta: 'Mark refunded',
      run: () => (!/^[A-Za-z0-9-]{4,60}$/.test(f.reference.trim()) ? setErr('Enter the refund transaction reference (4–60 letters, digits or dashes).') : act('refund', { action: 'complete', refund_id: target.id, reference: f.reference.trim() })),
    },
    'rf-reject': {
      title: `Reject refund ${target?.refund_number || ''}`,
      cta: 'Reject refund',
      danger: true,
      run: () => (f.reason.trim().length < 5 ? setErr('A rejection reason is required (at least 5 characters).') : act('refund', { action: 'reject', refund_id: target.id, reason: f.reason.trim() })),
    },
    'rf-fail': {
      title: `Refund transfer failed · ${target?.refund_number || ''}`,
      cta: 'Mark failed',
      danger: true,
      run: () => (f.reason.trim().length < 5 ? setErr('Describe what went wrong (at least 5 characters).') : act('refund', { action: 'fail', refund_id: target.id, reason: f.reason.trim() })),
    },
  }[k];

  const submit = async () => {
    setErr('');
    const r = CFG.run();
    if (r && typeof r.then === 'function' && (await r)) onClose();
  };
  // only the stages the order can move to next – never the current one (no "In transit" while already in transit)
  const stages = [['in_transit', o.status === 'out_for_delivery' ? 'Failed – back in transit' : 'In transit'], ['out_for_delivery', 'Out for delivery'], ['delivered', 'Delivered']].filter(([s]) => s !== o.status && !(o.status === 'in_transit' && s === 'in_transit'));

  return (
    <Modal open onClose={onClose} title={CFG.title} footer={<><button type="button" onClick={onClose} className="btn btn-secondary h-10 text-sm">Back</button><button type="button" onClick={submit} disabled={Boolean(busy)} className={`btn h-10 text-sm ${CFG.danger ? 'bg-danger text-white hover:opacity-90' : 'btn-accent'}`}>{busy ? 'Saving…' : CFG.cta}</button></>}>
      <div className="space-y-4 text-sm">
        {k === 'cancel' && (
          <>
            <p className="text-muted">The customer is notified with your reason. Reserved stock is restored{paid ? ` and a refund of ${money(o.total)} is opened automatically` : ''}.</p>
            <fieldset className="space-y-2">
              <legend className="mb-2 font-medium">Reason <span className="text-danger">*</span></legend>
              {[...SELLER_CANCEL_REASONS, 'Other'].map((r) => (
                <label key={r} className={`flex cursor-pointer items-center gap-3 rounded-lg border px-3 py-2 ${f.reason === r ? 'border-accent bg-accent-soft' : 'border-line hover:bg-raised'}`}>
                  <input type="radio" name="seller-reason" checked={f.reason === r} onChange={() => setF((x) => ({ ...x, reason: r }))} className="accent-[var(--hx-accent)]" /> {r}
                </label>
              ))}
            </fieldset>
            {f.reason === 'Other' && <textarea className="field min-h-[70px]" maxLength={200} placeholder="Reason shown to the customer" value={f.other} onChange={set('other')} aria-label="Other reason" />}
          </>
        )}
        {k === 'pay-reject' && (
          <>
            <p className="text-muted">The order returns to To Pay so the customer can submit a corrected reference (deadline extended by 12 hours).</p>
            <textarea className="field min-h-[80px]" maxLength={255} placeholder="e.g. No GCash transfer with this reference was received." value={f.note} onChange={set('note')} aria-label="Reason" />
          </>
        )}
        {k === 'shipment' && (
          <>
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <label className="block"><span className="mb-1 block font-medium">Courier *</span>
                <select className="field" value={f.courier} onChange={set('courier')}>{[...COURIERS, 'Other'].map((c) => <option key={c}>{c}</option>)}</select>
              </label>
              {f.courier === 'Other' && <label className="block"><span className="mb-1 block font-medium">Courier name *</span><input className="field" maxLength={40} value={f.courierOther} onChange={set('courierOther')} /></label>}
              <label className="block"><span className="mb-1 block font-medium">Tracking number *</span><input className="field font-mono" inputMode="numeric" pattern="[0-9]*" maxLength={12} placeholder="e.g. 987654321123" value={f.tracking_number} onChange={(e) => setF((x) => ({ ...x, tracking_number: e.target.value.replace(/\D/g, '').slice(0, 12) }))} /><span className="mt-1 block text-xs text-muted">Numbers only · up to 12 digits ({f.tracking_number.length}/12)</span></label>
              <label className="block"><span className="mb-1 block font-medium">Estimated delivery</span><input type="date" className="field" min={new Date().toISOString().slice(0, 10)} value={f.estimated_delivery} onChange={set('estimated_delivery')} /></label>
            </div>
            <label className="block"><span className="mb-1 block font-medium">Shipment details</span><textarea className="field min-h-[60px]" maxLength={300} placeholder="e.g. 1 box, 2.4 kg, insured ₱20,000" value={f.details} onChange={set('details')} /></label>
          </>
        )}
        {k === 'tracking' && (
          <>
            {!presetStage && <fieldset className={`grid gap-2 ${stages.length === 3 ? 'grid-cols-3' : 'grid-cols-2'}`}>
              <legend className="mb-2 font-medium">Shipping status *</legend>
              {stages.map(([k, label]) => (
                <label key={k} className={`flex cursor-pointer items-center justify-center rounded-lg border px-2 py-2 text-center text-xs font-semibold ${f.stage === k ? 'border-accent bg-accent text-on-accent' : 'border-line hover:bg-raised'}`}>
                  <input type="radio" name="stage" className="sr-only" checked={f.stage === k} onChange={() => setF((x) => ({ ...x, stage: k }))} /> {label}
                </label>
              ))}
            </fieldset>}
            <input className="field" maxLength={120} placeholder="Location (e.g. Cavite Sorting Hub)" value={f.location} onChange={set('location')} aria-label="Location" />
            <input className="field" maxLength={200} placeholder="Note (optional)" value={f.note} onChange={set('note')} aria-label="Note" />
            <label className="block"><span className="mb-1 block font-medium">{f.stage === 'delivered' ? 'Delivery date & time' : 'Update date & time'}</span><input type="datetime-local" className="field" max={max} value={f.at} onChange={set('at')} /></label>
            {f.stage === 'delivered' && o.payment_method === 'cod' && (
              <label className="flex cursor-pointer items-start gap-3 rounded-lg border border-line px-3 py-2.5">
                <input type="checkbox" className="mt-0.5 h-4 w-4 accent-[var(--hx-accent)]" checked={f.cod_collected} onChange={(e) => setF((x) => ({ ...x, cod_collected: e.target.checked }))} />
                <span><span className="font-medium">Cash of {money(o.total)} collected</span><span className="block text-xs text-muted">Tick only if the courier confirmed the collection. Otherwise confirm it later – the payment stays pending until then.</span></span>
              </label>
            )}
            <p className="text-xs text-muted">Shown to the customer as a manual update.</p>
          </>
        )}
        {k === 'ship' && (
          <>
            <p className="text-muted">The customer is notified with {o.shipment?.courier} tracking number <span className="font-mono">{o.shipment?.tracking_number}</span>.</p>
            <label className="block"><span className="mb-1 block font-medium">Handed to the courier on *</span><input type="datetime-local" className="field" max={max} value={f.at} onChange={set('at')} /></label>
            <p className="text-xs text-muted">Recorded as a manual shipment entry (no courier API). Can’t be in the future or before the order was confirmed.</p>
          </>
        )}
        {k === 'cod' && (
          <>
            <p className="text-muted">Confirm you received {money(o.total)} in cash from the {o.delivery_method === 'pickup' ? 'customer at the counter' : 'courier remittance'}. The payment is recorded under your name and the order becomes Paid.</p>
            <input className="field font-mono uppercase" maxLength={40} placeholder="Receipt / remittance no. (optional)" value={f.reference} onChange={(e) => setF((x) => ({ ...x, reference: e.target.value.replace(/[^A-Za-z0-9-]/g, '') }))} aria-label="Receipt or remittance number" />
            <input className="field" maxLength={200} placeholder="Note (optional)" value={f.note} onChange={set('note')} aria-label="Note" />
          </>
        )}
        {k === 'rf-create' && (
          <>
            <p className="text-muted">For price adjustments or goodwill credits. The refund is created as <b>approved</b>; process and complete it once the money is sent. Up to <b>{money(o.refundable)}</b> can still be refunded.</p>
            <label className="block"><span className="mb-1 block font-medium">Amount (₱) *</span><input type="number" min="1" step="0.01" max={o.refundable} className="field" value={f.amount} onChange={set('amount')} autoFocus /></label>
            <textarea className="field min-h-[70px]" maxLength={200} placeholder="Reason shown to the customer, e.g. Price dropped after purchase" value={f.reason} onChange={set('reason')} aria-label="Reason" />
          </>
        )}
        {k === 'rf-process' && (
          <>
            <p className="text-muted">Mark the refund as processing when you start the transfer.</p>
            <label className="block"><span className="mb-1 block font-medium">Refund via</span>
              <select className="field" value={f.method || target.method} onChange={set('method')}>{Object.entries(REFUND_METHODS).map(([v, l]) => <option key={v} value={v}>{l}</option>)}</select>
            </label>
            <label className="block"><span className="mb-1 block font-medium">Payout account</span><input className="field font-mono" maxLength={80} placeholder="09XXXXXXXXX / account no." value={f.payout_account} onChange={set('payout_account')} /></label>
          </>
        )}
        {k === 'rf-complete' && (
          <>
            <p className="text-muted">Send {money(target.amount)} via {REFUND_METHODS[target.method] || target.method}{target.payout_account ? ` to ${target.payout_account}` : ''}, then enter the transaction reference. The original payment record is kept and its refunded total updated.</p>
            <input className="field font-mono uppercase" maxLength={60} placeholder="Refund reference no." value={f.reference} onChange={(e) => setF((x) => ({ ...x, reference: e.target.value.replace(/[^A-Za-z0-9-]/g, '') }))} aria-label="Refund reference" autoFocus />
          </>
        )}
        {(k === 'rf-reject' || k === 'rf-fail') && (
          <textarea className="field min-h-[80px]" maxLength={200} placeholder={k === 'rf-reject' ? 'Why is this refund rejected? (shown to the customer)' : 'e.g. GCash number not registered – transfer bounced'} value={f.reason} onChange={set('reason')} aria-label="Reason" autoFocus />
        )}
        {(k === 'cr-approve' || k === 'cr-decline') && (
          <>
            <p className="rounded-lg bg-raised p-3">Customer’s reason: “{o.cancel_request?.reason}”</p>
            {k === 'cr-approve' && <p className="text-muted">The order is cancelled and stock restored{paid ? `; a refund of ${money(o.total)} is opened` : ''}.</p>}
            <textarea className="field min-h-[70px]" maxLength={255} placeholder={k === 'cr-decline' ? 'Why? e.g. Your order was already handed to the courier.' : 'Message to the customer (optional)'} value={f.note} onChange={set('note')} aria-label="Message" />
          </>
        )}
        {err && <p className="rounded-lg bg-danger-soft px-3 py-2 text-danger" role="alert">{err}</p>}
      </div>
    </Modal>
  );
}

