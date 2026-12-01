import { useCallback, useEffect, useRef, useState } from 'react';
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { AdminAPI } from '../../lib/api';
import { useLoad } from '../../lib/useLoad';
import { useToast } from '../../context/ToastContext';
import { useConfirm } from '../../context/ConfirmContext';
import { imgSrc } from '../../lib/format';
import { useAdmin } from '../AdminContext';
import { Field } from '../../components/form/Fields';
import { PageTitle, StatCard, Toolbar, SearchBox, Select, Tabs, Table, td, Badge, Modal, Loading, Stars, Card, dt, ago, money } from '../ui';
import { ReturnBadge } from '../../components/OrderTimeline';
import { OPEN_RETURN, RETURN_META, PAY_LABEL, REFUND_METHODS } from '../../lib/orderStatus';
import { RefundRecords } from '../../components/MoneyRecords';
import {
  StarIcon, ChatIcon, TrashIcon, EditIcon, PlusIcon, OrdersIcon, WrenchIcon, ReturnIcon, MailIcon, BellIcon, CheckIcon, ArrowRight, UserIcon, ChevronDown,
} from '../../components/Icons';

const useDebounced = (v, ms = 300) => {
  const [d, setD] = useState(v);
  useEffect(() => {
    const t = setTimeout(() => setD(typeof v === 'string' ? v.trim() : v), ms);
    return () => clearTimeout(t);
  }, [v, ms]);
  return d;
};
const ErrorBox = ({ error }) => <p className="card p-8 text-center text-sm text-danger">{error}</p>;

/* ═════════════════════════ Reviews (view / reply) ═════════════════════════ */
export function Reviews() {
  const { showToast } = useToast();
  const confirm = useConfirm();
  const [rating, setRating] = useState('');
  const [replied, setReplied] = useState('');
  const [search, setSearch] = useState('');
  const q = useDebounced(search);
  const { data, error, reload } = useLoad(() => AdminAPI.reviews({ rating, replied, search: q }), [rating, replied, q], { admin: true });
  const [replying, setReplying] = useState(null);
  const [text, setText] = useState('');
  const [busy, setBusy] = useState(false);

  const openReply = (r) => {
    setReplying(r);
    setText(r.admin_reply || '');
  };
  const send = async (value) => {
    setBusy(true);
    try {
      const d = await AdminAPI.replyReview(replying.id, value);
      showToast(d.message, true);
      setReplying(null);
      reload();
    } catch (e) {
      showToast(e.message, false);
    } finally {
      setBusy(false);
    }
  };
  const remove = async (r) => {
    if (!(await confirm({ title: 'Delete this review?', message: 'Only remove reviews that are spam or abusive. The product rating will be recalculated.', confirmText: 'Delete', danger: true }))) return;
    try {
      const d = await AdminAPI.deleteReview(r.id);
      showToast(d.message, true);
      reload();
    } catch (e) {
      showToast(e.message, false);
    }
  };

  return (
    <>
      <PageTitle title="Product reviews" text="Reviews from verified buyers. Replies appear publicly under the review on the product page." />
      {data && (
        <div className="mb-6 grid grid-cols-1 gap-3 sm:grid-cols-3">
          <StatCard label="Average rating" value={data.summary.count ? `${data.summary.average} / 5` : '–'} icon={StarIcon} tone="warning" />
          <StatCard label="Total reviews" value={data.summary.count} icon={ChatIcon} tone="neutral" />
          <StatCard label="Awaiting reply" value={data.summary.unreplied} icon={MailIcon} tone={data.summary.unreplied ? 'danger' : 'success'} onClick={() => setReplied(replied === 'no' ? '' : 'no')} active={replied === 'no'} />
        </div>
      )}
      <Toolbar>
        <SearchBox value={search} onChange={setSearch} placeholder="Search review text or reviewer" />
        <Select label="Rating" value={rating} onChange={setRating}>
          <option value="">All ratings</option>{[5, 4, 3, 2, 1].map((n) => <option key={n} value={n}>{n} star{n > 1 ? 's' : ''}</option>)}
        </Select>
        <Select label="Reply status" value={replied} onChange={setReplied}>
          <option value="">Replied & unreplied</option><option value="no">Awaiting reply</option><option value="yes">Replied</option>
        </Select>
      </Toolbar>
      {error && !data ? <ErrorBox error={error} /> : !data ? <Loading /> : data.reviews.length === 0 ? (
        <div className="card px-6 py-16 text-center text-sm text-muted">No reviews yet. Customers can review products after receiving their order.</div>
      ) : (
        <ul className="space-y-3">
          {data.reviews.map((r) => (
            <li key={r.id} className="card p-4 sm:p-5">
              <div className="flex flex-col gap-4 sm:flex-row">
                <Link to={`/product/${r.product_id}`} target="_blank" className="flex shrink-0 items-center gap-3 sm:w-56">
                  <span className="media-thumb h-12 w-12 shrink-0 p-1"><img src={imgSrc({ image: r.product_image })} alt="" /></span>
                  <span className="line-clamp-2 text-sm font-medium hover:text-primary-ink">{r.product_name}</span>
                </Link>
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <Stars value={r.rating} />
                    <span className="text-sm font-semibold">{r.reviewer_name}</span>
                    <span className="text-xs text-faint">{dt(r.created_at)}</span>
                    {!r.admin_reply && <Badge tone="warning">Needs reply</Badge>}
                  </div>
                  <p className="mt-1.5 whitespace-pre-line text-sm text-muted">{r.review || <em>No written review.</em>}</p>
                  {r.admin_reply && (
                    <div className="mt-3 rounded-xl border-l-2 border-primary bg-primary-soft/60 px-3 py-2 text-sm">
                      <p className="text-xs font-semibold text-primary-ink">Response from HEXORA TECH</p>
                      <p className="mt-0.5 whitespace-pre-line">{r.admin_reply}</p>
                    </div>
                  )}
                </div>
                <div className="flex shrink-0 gap-2 sm:flex-col">
                  <button type="button" onClick={() => openReply(r)} className="btn btn-secondary h-9 px-3 text-sm"><EditIcon className="h-4 w-4" />{r.admin_reply ? 'Edit reply' : 'Reply'}</button>
                  <button type="button" onClick={() => remove(r)} className="btn h-9 px-3 text-sm text-danger hover:bg-danger-soft"><TrashIcon className="h-4 w-4" />Delete</button>
                </div>
              </div>
            </li>
          ))}
        </ul>
      )}
      <Modal open={!!replying} onClose={() => setReplying(null)} title="Reply to review"
        footer={<>
          {replying?.admin_reply && <button type="button" disabled={busy} onClick={() => send('')} className="btn mr-auto h-10 px-3 text-sm text-danger hover:bg-danger-soft">Remove reply</button>}
          <button type="button" onClick={() => setReplying(null)} className="btn btn-secondary h-10 px-4 text-sm">Cancel</button>
          <button type="button" disabled={busy || text.trim().length < 2} onClick={() => send(text.trim())} className="btn btn-primary h-10 px-4 text-sm">{busy ? 'Posting…' : 'Post reply'}</button>
        </>}>
        {replying && (
          <>
            <div className="mb-4 rounded-xl bg-subtle p-3 text-sm">
              <div className="flex items-center gap-2"><Stars value={replying.rating} /><span className="font-semibold">{replying.reviewer_name}</span></div>
              <p className="mt-1 text-muted">{replying.review}</p>
            </div>
            <Field label="Your public reply" htmlFor="rv-reply" help={`${text.length}/1000 · Thank the customer and address any concern.`}>
              <textarea id="rv-reply" rows={5} maxLength={1000} className="field min-h-[120px] py-2.5" placeholder="Thanks for choosing HEXORA TECH! We're glad the card runs cool and quiet in your build…" value={text} onChange={(e) => setText(e.target.value)} />
            </Field>
          </>
        )}
      </Modal>
    </>
  );
}

/* ═════════════════════════ Notifications ═════════════════════════ */
const N_ICON = { order: OrdersIcon, ticket: WrenchIcon, return: ReturnIcon, feedback: StarIcon, chat: ChatIcon };
export function Notifications() {
  const { showToast } = useToast();
  const { refreshUnread } = useAdmin();
  const navigate = useNavigate();
  const [filter, setFilter] = useState('');
  const { data, setData, error } = useLoad(() => AdminAPI.notifications({ filter, limit: 100 }), [filter], { admin: true });

  const open = async (n) => {
    if (!n.is_read) {
      AdminAPI.readNotification(n.id).then(refreshUnread).catch(() => {});
      setData((d) => ({ ...d, unread: Math.max(0, d.unread - 1), notifications: d.notifications.map((x) => (x.id === n.id ? { ...x, is_read: true } : x)) }));
    }
    if (n.related_link) navigate(n.related_link);
  };
  const readAll = async () => {
    try {
      const d = await AdminAPI.readAllNotifications();
      setData((cur) => ({ ...cur, unread: 0, notifications: cur.notifications.map((x) => ({ ...x, is_read: true })) }));
      refreshUnread();
      showToast(d.message, true);
    } catch (e) {
      showToast(e.message, false);
    }
  };
  const remove = async (n) => {
    try {
      await AdminAPI.deleteNotification(n.id);
      setData((cur) => ({ ...cur, unread: cur.unread - (n.is_read ? 0 : 1), notifications: cur.notifications.filter((x) => x.id !== n.id) }));
      refreshUnread();
    } catch (e) {
      showToast(e.message, false);
    }
  };

  return (
    <>
      <PageTitle title="Notifications" text="New orders, tickets, return requests, feedback and chat messages." actions={data?.unread > 0 && <button type="button" onClick={readAll} className="btn btn-secondary h-10 px-4 text-sm"><CheckIcon className="h-4 w-4" /> Mark all as read</button>} />
      <div className="card mb-4 p-2">
        <Tabs value={filter} onChange={setFilter} items={[['', 'All'], ['unread', 'Unread', data?.unread], ['order', 'Orders'], ['ticket', 'Tickets'], ['return', 'Returns'], ['chat', 'Live chat'], ['feedback', 'Feedback']]} />
      </div>
      {error && !data ? <ErrorBox error={error} /> : !data ? <Loading /> : data.notifications.length === 0 ? (
        <div className="card px-6 py-16 text-center text-sm text-muted"><BellIcon className="mx-auto mb-3 h-8 w-8 text-faint" />You're all caught up.</div>
      ) : (
        <ul className="card divide-y divide-line overflow-hidden">
          {data.notifications.map((n) => {
            const Icon = N_ICON[n.type] || BellIcon;
            return (
              <li key={n.id} className={`group flex items-start gap-3 px-4 py-3.5 ${n.is_read ? '' : 'bg-primary-soft/40'}`}>
                <span className={`mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-full ${n.is_read ? 'bg-raised text-muted' : 'bg-primary text-on-primary'}`}><Icon className="h-4 w-4" /></span>
                <button type="button" onClick={() => open(n)} className="min-w-0 flex-1 text-left">
                  <p className={`text-sm ${n.is_read ? '' : 'font-semibold'}`}>{n.title}</p>
                  {n.message && <p className="truncate text-sm text-muted">{n.message}</p>}
                  <p className="mt-0.5 text-xs text-faint">{n.customer_name && `${n.customer_name} · `}{ago(n.created_at)}</p>
                </button>
                {!n.is_read && <span className="mt-2 h-2 w-2 shrink-0 rounded-full bg-primary" aria-label="Unread" />}
                <button type="button" onClick={() => remove(n)} className="rounded-lg p-1.5 text-faint opacity-60 hover:bg-raised hover:text-danger group-hover:opacity-100" aria-label="Delete notification"><TrashIcon className="h-4 w-4" /></button>
              </li>
            );
          })}
        </ul>
      )}
    </>
  );
}

/* ═════════════════════════ Support tickets ═════════════════════════ */
const T_STATUSES = [['open', 'Open'], ['in_progress', 'In progress'], ['resolved', 'Resolved'], ['closed', 'Closed']];
export function Tickets() {
  const { id } = useParams();
  const navigate = useNavigate();
  const [params, setParams] = useSearchParams();
  const status = params.get('status') || '';
  const [search, setSearch] = useState('');
  const q = useDebounced(search);
  const { data, error, reload } = useLoad(() => AdminAPI.tickets({ status, search: q }), [status, q], { admin: true });

  return (
    <>
      <PageTitle title="Support tickets" text="Order issues, warranty claims and technical questions from customers." />
      <div className="card mb-4 p-2">
        <Tabs value={status} onChange={(v) => setParams(v ? { status: v } : {}, { replace: true })} items={[['', 'All', data && Object.values(data.counts).reduce((a, b) => a + b, 0)], ...T_STATUSES.map(([k, l]) => [k, l, data?.counts[k]])]} />
      </div>
      <Toolbar><SearchBox value={search} onChange={setSearch} placeholder="Ticket no., subject, customer or order no." /></Toolbar>
      {error && !data ? <ErrorBox error={error} /> : !data ? <Loading /> : (
        <Table head={['Ticket', 'Subject', 'Customer', 'Category', 'Priority', 'Updated', 'Status']} empty={data.tickets.length === 0 && 'No tickets found.'}>
          {data.tickets.map((t) => (
            <tr key={t.id} className="cursor-pointer hover:bg-raised" onClick={() => navigate(`/admin/tickets/${t.id}`)}>
              <td className={`${td} whitespace-nowrap font-mono text-xs font-semibold`}>{t.ticket_number}</td>
              <td className={td}><p className="max-w-[260px] truncate font-medium">{t.subject}</p>{t.order_number && <p className="text-xs text-muted">Order {t.order_number}</p>}</td>
              <td className={td}><p className="truncate">{t.customer_name}</p><p className="truncate text-xs text-muted">{t.customer_email}</p></td>
              <td className={`${td} text-muted`}>{t.category}</td>
              <td className={td}><Badge tone={t.priority === 'high' ? 'danger' : t.priority === 'medium' ? 'warning' : 'neutral'}><span className="capitalize">{t.priority}</span></Badge></td>
              <td className={`${td} whitespace-nowrap text-muted`}>{ago(t.updated_at)}</td>
              <td className={td}><Badge status={t.status} /></td>
            </tr>
          ))}
        </Table>
      )}
      {id && <TicketThread id={id} onClose={() => navigate(`/admin/tickets${status ? `?status=${status}` : ''}`)} onChanged={reload} />}
    </>
  );
}

function TicketThread({ id, onClose, onChanged }) {
  const { showToast } = useToast();
  const { data: t, setData, error } = useLoad(() => AdminAPI.ticket(id), [id], { admin: true });
  const [msg, setMsg] = useState('');
  const [after, setAfter] = useState('');
  const [busy, setBusy] = useState(false);

  const reply = async () => {
    setBusy(true);
    try {
      const d = await AdminAPI.replyTicket(id, msg.trim(), after || undefined);
      setData(d.ticket);
      setMsg('');
      setAfter('');
      showToast(d.message, true);
      onChanged();
    } catch (e) {
      showToast(e.message, false);
    } finally {
      setBusy(false);
    }
  };
  const setStatus = async (s) => {
    try {
      const d = await AdminAPI.setTicketStatus(id, s);
      setData(d.ticket);
      showToast(d.message, true);
      onChanged();
    } catch (e) {
      showToast(e.message, false);
    }
  };

  return (
    <Modal open onClose={onClose} size="max-w-2xl" title={t ? `${t.ticket_number} · ${t.subject}` : 'Ticket'}>
      {error && !t ? <p className="text-sm text-danger">{error}</p> : !t ? <Loading /> : (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center gap-2 text-sm">
            <Badge status={t.status} />
            <Badge tone={t.priority === 'high' ? 'danger' : t.priority === 'medium' ? 'warning' : 'neutral'}><span className="capitalize">{t.priority} priority</span></Badge>
            <span className="text-muted">{t.category}</span>
            {t.order_number && <Link to={`/admin/orders?search=${t.order_number}`} className="font-mono text-xs text-primary-ink hover:underline">{t.order_number}</Link>}
            <select aria-label="Ticket status" className="field ml-auto h-9 w-auto py-0 text-sm" value={t.status} onChange={(e) => setStatus(e.target.value)}>
              {T_STATUSES.map(([k, l]) => <option key={k} value={k}>{l}</option>)}
            </select>
          </div>
          <div className="rounded-xl bg-subtle p-4 text-sm">
            <p className="flex items-center gap-2 font-semibold"><UserIcon className="h-4 w-4" />{t.customer_name} <span className="font-normal text-muted">· {t.customer_email}</span></p>
            <p className="mt-2 whitespace-pre-line">{t.issue_description}</p>
            {t.attachment_path && <a href={t.attachment_path} target="_blank" rel="noreferrer"><img src={t.attachment_path} alt="Customer attachment" className="mt-3 max-h-48 rounded-lg border border-line" /></a>}
            <p className="mt-2 text-xs text-faint">{dt(t.created_at)}</p>
          </div>
          <ul className="space-y-3">
            {t.replies.map((r, i) => (
              <li key={i} className={`flex ${r.sender_type === 'admin' ? 'justify-end' : ''}`}>
                <div className={`max-w-[85%] rounded-2xl px-4 py-2.5 text-sm ${r.sender_type === 'admin' ? 'rounded-br-sm bg-primary text-on-primary' : 'rounded-bl-sm border border-line bg-surface'}`}>
                  <p className="whitespace-pre-line">{r.message}</p>
                  <p className={`mt-1 text-[11px] ${r.sender_type === 'admin' ? 'opacity-75' : 'text-faint'}`}>{r.sender_type === 'admin' ? 'HEXORA Support' : t.customer_name} · {dt(r.created_at)}</p>
                </div>
              </li>
            ))}
          </ul>
          {t.status !== 'closed' ? (
            <div className="rounded-xl border border-line p-3">
              <label htmlFor="tk-reply" className="sr-only">Reply</label>
              <textarea id="tk-reply" rows={3} maxLength={2000} className="field min-h-[90px] border-0 py-2 shadow-none focus:ring-0" placeholder="Write a reply to the customer…" value={msg} onChange={(e) => setMsg(e.target.value)} />
              <div className="mt-2 flex flex-wrap items-center justify-end gap-2">
                <select aria-label="Status after reply" className="field h-9 w-auto py-0 text-sm" value={after} onChange={(e) => setAfter(e.target.value)}>
                  <option value="">Keep status</option><option value="in_progress">Mark in progress</option><option value="resolved">Mark resolved</option>
                </select>
                <button type="button" disabled={busy || msg.trim().length < 2} onClick={reply} className="btn btn-primary h-9 px-4 text-sm">{busy ? 'Sending…' : 'Send reply'}</button>
              </div>
            </div>
          ) : <p className="text-center text-sm text-muted">This ticket is closed. Reopen it to reply.</p>}
          {t.status !== 'resolved' && t.status !== 'closed' && (
            <button type="button" onClick={() => setStatus('resolved')} className="btn btn-secondary h-10 w-full text-sm"><CheckIcon className="h-4 w-4" /> Mark as resolved</button>
          )}
        </div>
      )}
    </Modal>
  );
}

/* ═════════════════════════ Returns & refunds (lifecycle) ═════════════════════════ */
const R_TABS = [['open', 'Open'], ['submitted', 'New'], ['under_review', 'Under review'], ['awaiting_shipment', 'Awaiting item'], ['in_transit', 'In transit'], ['returned', 'Received'], ['refund_processing', 'Refund processing'], ['refunded', 'Refunded'], ['completed', 'Completed'], ['rejected', 'Rejected'], ['', 'All']];
const R_OPEN = OPEN_RETURN;
const R_TYPE = { refund: 'Refund only', return: 'Return & refund', replacement: 'Replacement' };
const wantsMoney = (r) => ['refund', 'return'].includes(r.request_type);

/** What the store can do next for a request (mirrors server/services/returnLifecycle.js). */
function returnNext(r) {
  switch (r.status) {
    case 'submitted': return ['Review', 'accent'];
    case 'under_review': return r.info_request?.message && !r.info_request?.responded_at ? ['Waiting for customer', 'muted'] : ['Decide', 'accent'];
    case 'awaiting_shipment': return ['Waiting for item', 'muted'];
    case 'in_transit': return ['Confirm received', 'accent'];
    case 'approved': return r.require_return ? ['Waiting for item', 'muted'] : wantsMoney(r) ? ['Process refund', 'accent'] : ['Complete', 'accent'];
    case 'returned': return wantsMoney(r) ? ['Process refund', 'accent'] : ['Complete', 'accent'];
    case 'refund_processing': return ['Complete refund', 'accent'];
    case 'refunded': return ['Close request', 'accent'];
    default: return ['View', 'muted'];
  }
}

export function Returns() {
  const [params, setParams] = useSearchParams();
  const status = params.has('status') ? params.get('status') : params.get('search') ? '' : 'open';
  const [search, setSearch] = useState(params.get('search') || '');
  const q = useDebounced(search);
  const { data, error, reload } = useLoad(() => AdminAPI.returns({ status, search: q }), [status, q], { admin: true });
  const [viewingId, setViewingId] = useState(null);
  const viewing = data?.requests.find((r) => r.id === viewingId) || null;
  const count = (k) => {
    if (!data) return undefined;
    if (k === 'open') return R_OPEN.reduce((n, s) => n + (data.counts[s] || 0), 0);
    if (k === '') return Object.values(data.counts).reduce((a, b) => a + b, 0);
    return data.counts[k];
  };
  const urlSearch = params.get('search') || '';
  const autoOpened = useRef('');
  useEffect(() => {
    setSearch(urlSearch);
  }, [urlSearch]);
  useEffect(() => {
    if (urlSearch && q === urlSearch && data?.requests.length === 1 && autoOpened.current !== urlSearch) {
      autoOpened.current = urlSearch;
      setViewingId(data.requests[0].id);
    }
  }, [data, urlSearch, q]);

  return (
    <>
      <PageTitle title="Returns & refunds" text="Review evidence, approve or reject, receive items and release refunds. Every decision is logged and shown to the customer." />
      <div className="card mb-4 p-2">
        <Tabs value={status} onChange={(v) => setParams({ status: v }, { replace: true })} items={R_TABS.map(([k, l]) => [k, l, count(k)])} />
      </div>
      <Toolbar><SearchBox value={search} onChange={setSearch} placeholder="Request no., order no., customer or product" /></Toolbar>
      {error && !data ? <ErrorBox error={error} /> : !data ? <Loading /> : (
        <Table head={['Request', 'Product', 'Customer', 'Type', 'Reason', 'Updated', 'Status', { label: 'Next step', className: 'text-right' }]} empty={data.requests.length === 0 && 'No return or refund requests here.'}>
          {data.requests.map((r) => {
            const [label, tone] = returnNext(r);
            return (
              <tr key={r.id} className="cursor-pointer hover:bg-raised" onClick={() => setViewingId(r.id)}>
                <td className={td}><p className="whitespace-nowrap font-mono text-xs font-semibold">{r.request_number}</p><p className="text-xs text-muted">{r.order_number}</p></td>
                <td className={td}><div className="flex items-center gap-2"><span className="media-thumb h-9 w-9 shrink-0 p-0.5"><img src={imgSrc(r)} alt="" /></span><p className="max-w-[200px] truncate">{r.product_name}</p></div></td>
                <td className={td}>{r.customer_name}</td>
                <td className={`${td} whitespace-nowrap`}>{R_TYPE[r.request_type] || r.request_type}</td>
                <td className={`${td} text-muted`}>{r.reason_category}</td>
                <td className={`${td} whitespace-nowrap text-muted`}>{ago(r.updated_at || r.created_at)}</td>
                <td className={td}><ReturnBadge status={r.status} /></td>
                <td className={`${td} text-right`}><span className={`btn h-8 whitespace-nowrap px-3 text-xs ${tone === 'accent' ? 'btn-accent' : 'btn-secondary'}`}>{label}</span></td>
              </tr>
            );
          })}
        </Table>
      )}
      {viewing && <ReturnDetail r={viewing} onClose={() => setViewingId(null)} onChanged={reload} />}
    </>
  );
}

function ReturnDetail({ r, onClose, onChanged }) {
  const { showToast } = useToast();
  const [form, setForm] = useState(null); // which action form is open
  const [f, setF] = useState({ note: '', instructions: '', require_return: r.request_type !== 'refund', restock: r.product_condition !== 'Damaged', amount: String(r.line_total || ''), method: r.payment_method === 'cod' ? 'cash' : REFUND_METHODS[r.payment_method] ? r.payment_method : 'gcash', reference: '' });
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    setForm(null);
    setErr('');
  }, [r.id, r.status]);
  const run = async (action, body = {}) => {
    setBusy(true);
    setErr('');
    try {
      const d = await AdminAPI.returnAction(r.id, action, body);
      showToast(d.message, true);
      setForm(null);
      setF((x) => ({ ...x, note: '', reference: '' }));
      onChanged();
    } catch (e) {
      setErr(e.message);
    } finally {
      setBusy(false);
    }
  };
  const set = (k) => (e) => setF((x) => ({ ...x, [k]: e.target.type === 'checkbox' ? e.target.checked : e.target.value }));
  const photos = [...(r.photos || []), ...(r.damage_photo_path && !(r.photos || []).includes(r.damage_photo_path) ? [r.damage_photo_path] : [])];
  const waitingInfo = r.info_request?.message && !r.info_request?.responded_at;
  const btn = (key, label, cls = 'btn-accent') => <button type="button" onClick={() => { setErr(''); setForm(key); }} disabled={busy} className={`btn h-9 px-4 text-sm ${cls} ${form === key ? 'ring-2 ring-accent' : ''}`}>{label}</button>;

  const actions = [];
  if (r.status === 'submitted') actions.push(<button key="rv" type="button" onClick={() => run('review')} disabled={busy} className="btn btn-secondary h-9 px-4 text-sm">Start review</button>);
  if (['submitted', 'under_review'].includes(r.status)) actions.push(btn('approve', 'Approve'), btn('reject', 'Reject', 'btn-danger-outline'), btn('request_info', 'Request info', 'btn-secondary'));
  if (['awaiting_shipment', 'in_transit'].includes(r.status)) actions.push(btn('receive', 'Confirm item received'));
  if (wantsMoney(r) && (r.status === 'returned' || (r.status === 'approved' && !r.require_return))) actions.push(btn('refund_start', 'Process refund'));
  if (r.status === 'refund_processing') actions.push(btn('refund_complete', 'Complete refund'));
  if (r.status === 'refunded' || (!wantsMoney(r) && (r.status === 'returned' || (r.status === 'approved' && !r.require_return)))) actions.push(btn('complete', r.request_type === 'replacement' ? 'Replacement sent – complete' : 'Close request'));

  const submitForm = () => {
    const note = f.note.trim();
    if (form === 'approve') return run('approve', { note, require_return: f.require_return, instructions: f.instructions.trim() });
    if (form === 'reject') return note.length < 5 ? setErr('A reason is required (at least 5 characters).') : run('reject', { note });
    if (form === 'request_info') return note.length < 5 ? setErr('Tell the customer what you need (at least 5 characters).') : run('request_info', { note });
    if (form === 'receive') return run('receive', { note, restock: f.restock });
    if (form === 'refund_start') return run('refund_start', { amount: f.amount, method: f.method });
    if (form === 'refund_complete') return /^[A-Za-z0-9-]{4,60}$/.test(f.reference.trim()) ? run('refund_complete', { reference: f.reference.trim() }) : setErr('Enter the refund transaction reference.');
    if (form === 'complete') return run('complete', { note });
    return null;
  };
  const FORM_CTA = { approve: 'Approve request', reject: 'Reject request', request_info: 'Send request', receive: 'Confirm received', refund_start: 'Start refund', refund_complete: 'Mark refunded', complete: 'Complete request' };

  return (
    <Modal open onClose={onClose} size="max-w-3xl" title={`${r.request_number} · ${R_TYPE[r.request_type] || r.request_type}`}
      footer={<button type="button" onClick={onClose} className="btn btn-secondary h-10 px-4 text-sm">Close</button>}>
      <div className="space-y-5 text-sm">
        <div className="flex flex-wrap items-center gap-2"><ReturnBadge status={r.status} />{r.require_return && !['submitted', 'under_review', 'rejected'].includes(r.status) && <Badge tone="neutral">Item must be returned</Badge>}</div>
        <div className="flex items-start gap-3 rounded-xl border border-line p-3">
          <span className="media-thumb h-14 w-14 shrink-0 p-1"><img src={imgSrc(r)} alt="" /></span>
          <dl className="grid flex-1 grid-cols-2 gap-x-6 gap-y-1.5 sm:grid-cols-3">
            {[['Product', r.product_name], ...(r.variation ? [['Variation', `${r.variation}${r.sku ? ` · ${r.sku}` : ''}`]] : []), ['Quantity', r.quantity || 1], ['Line value', money(r.line_total)], ['Customer', `${r.customer_name}`], ['Order', <Link key="o" to={`/admin/orders?search=${r.order_number}`} className="font-mono hover:text-accent-ink">{r.order_number}</Link>], ['Paid with', PAY_LABEL[r.payment_method] || '—'], ['Delivered', dt(r.delivered_at || r.purchase_date, false)], ['Reason', r.reason_category], ['Condition', r.product_condition]].map(([k, v]) => (
              <div key={k}><dt className="text-xs text-muted">{k}</dt><dd className="font-medium">{v}</dd></div>
            ))}
          </dl>
        </div>
        <div className="rounded-xl bg-subtle p-3"><p className="text-xs text-muted">Customer’s description</p><p className="mt-1 whitespace-pre-line">{r.reason}</p></div>
        {photos.length > 0 && (
          <div><p className="mb-1.5 text-xs font-semibold uppercase tracking-wide text-muted">Evidence ({photos.length})</p>
            <div className="flex flex-wrap gap-2">{photos.map((p) => <a key={p} href={p} target="_blank" rel="noreferrer" className="h-24 w-24 overflow-hidden rounded-lg border border-line"><img src={p} alt="Evidence" className="h-full w-full object-cover" /></a>)}</div>
          </div>
        )}
        {r.info_request?.message && (
          <div className="rounded-xl border border-line p-3">
            <p className="text-xs text-muted">You asked · {dt(r.info_request.requested_at)}</p><p>{r.info_request.message}</p>
            {r.info_request.responded_at ? <><p className="mt-2 text-xs text-muted">Customer replied · {dt(r.info_request.responded_at)}</p><p className="whitespace-pre-line">{r.info_request.response}</p></> : <p className="mt-2 text-xs font-medium text-warning">Waiting for the customer’s reply…</p>}
          </div>
        )}
        {r.return_shipment?.tracking_number && <p className="rounded-xl border border-line p-3">Customer shipped the item via <b>{r.return_shipment.courier}</b> · <span className="font-mono">{r.return_shipment.tracking_number}</span> · {dt(r.return_shipment.shipped_at)}</p>}
        {r.received_at && <p className="text-success">Item received {dt(r.received_at)}{r.restocked_qty ? ` · ${r.restocked_qty} unit(s) restocked` : ' · not restocked'}</p>}
        {r.refund && <RefundRecords refunds={[r.refund]} admin />}

        {actions.length > 0 ? (
          <div className="rounded-xl border border-accent-soft-line bg-accent-soft p-4">
            <p className="mb-3 text-xs font-semibold uppercase tracking-wide text-accent-ink">Actions</p>
            {waitingInfo && <p className="mb-3 text-sm text-muted">You can still decide now, or wait for the customer’s reply.</p>}
            <div className="flex flex-wrap gap-2">{actions}</div>
            {form && (
              <div className="mt-4 space-y-3 rounded-lg border border-line bg-surface p-4">
                {form === 'approve' && (
                  <>
                    <label className="flex items-start gap-2"><input type="checkbox" className="mt-0.5 h-4 w-4 accent-[var(--hx-accent)]" checked={f.require_return} onChange={set('require_return')} /><span><span className="font-medium">Customer must send the item back</span><span className="block text-xs text-muted">Untick for refund-only cases (e.g. missing item, low-value defect).</span></span></label>
                    {f.require_return && <textarea className="field min-h-[70px]" maxLength={1000} placeholder="Return instructions (leave empty for the standard store drop-off / shipping instructions)" value={f.instructions} onChange={set('instructions')} aria-label="Return instructions" />}
                    <textarea className="field min-h-[60px]" maxLength={1000} placeholder="Message to the customer (optional)" value={f.note} onChange={set('note')} aria-label="Message" />
                  </>
                )}
                {['reject', 'request_info', 'complete'].includes(form) && (
                  <textarea className="field min-h-[80px]" maxLength={1000} autoFocus placeholder={form === 'reject' ? 'Reason shown to the customer (required)' : form === 'request_info' ? 'e.g. Please send a photo of the serial number sticker and a short video of the issue.' : 'Note (optional), e.g. replacement shipped via J&T 1234567'} value={f.note} onChange={set('note')} aria-label="Note" />
                )}
                {form === 'receive' && (
                  <>
                    <label className="flex items-start gap-2"><input type="checkbox" className="mt-0.5 h-4 w-4 accent-[var(--hx-accent)]" checked={f.restock} onChange={set('restock')} /><span><span className="font-medium">Put {r.quantity || 1} unit(s) back into stock</span><span className="block text-xs text-muted">Untick if the item is damaged or defective and cannot be resold.</span></span></label>
                    <textarea className="field min-h-[60px]" maxLength={1000} placeholder="Inspection note (optional)" value={f.note} onChange={set('note')} aria-label="Inspection note" />
                  </>
                )}
                {form === 'refund_start' && (
                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                    <label className="block"><span className="mb-1 block font-medium">Amount (max {money(r.line_total)})</span><input type="number" min="1" step="0.01" max={r.line_total} className="field" value={f.amount} onChange={set('amount')} /></label>
                    <label className="block"><span className="mb-1 block font-medium">Refund to</span>
                      <select className="field" value={f.method} onChange={set('method')}>{Object.entries(REFUND_METHODS).map(([v, l]) => <option key={v} value={v}>{l}</option>)}</select>
                    </label>
                  </div>
                )}
                {form === 'refund_complete' && <input className="field font-mono uppercase" maxLength={60} autoFocus placeholder="Refund transaction reference" value={f.reference} onChange={(e) => setF((x) => ({ ...x, reference: e.target.value.replace(/[^A-Za-z0-9-]/g, '') }))} aria-label="Refund reference" />}
                <div className="flex justify-end gap-2">
                  <button type="button" onClick={() => setForm(null)} className="btn btn-secondary h-9 px-3 text-sm">Cancel</button>
                  <button type="button" onClick={submitForm} disabled={busy} className={`btn h-9 px-4 text-sm ${form === 'reject' ? 'bg-danger text-white hover:opacity-90' : 'btn-accent'}`}>{busy ? 'Saving…' : FORM_CTA[form]}</button>
                </div>
              </div>
            )}
            {err && <p role="alert" className="mt-3 rounded-lg bg-danger-soft px-3 py-2 text-danger">{err}</p>}
          </div>
        ) : r.admin_note ? <div className="rounded-xl border border-line p-3"><p className="text-xs text-muted">Response to customer</p><p className="whitespace-pre-line">{r.admin_note}</p></div> : null}

        <div>
          <p className="mb-2 text-xs font-semibold uppercase tracking-wide text-muted">Decision log</p>
          {!(r.history || []).length && <p className="text-muted">Filed {dt(r.created_at)} (before decision logging was added).</p>}
          <ul className="space-y-2 border-l-2 border-line pl-4">
            {[...(r.history || [])].reverse().map((h, i) => (
              <li key={i}><span className="font-medium">{RETURN_META[h.status]?.label || h.status}</span>{h.note ? <span className="text-muted"> – {h.note}</span> : null}<span className="block text-xs text-faint">{dt(h.at)} · {h.actor_type === 'customer' ? 'Customer' : h.actor_type === 'system' ? 'System' : h.actor_name || 'Admin'}</span></li>
            ))}
          </ul>
        </div>
      </div>
    </Modal>
  );
}

/* ═════════════════════════ Live chat ═════════════════════════ */
export function LiveChat() {
  const { showToast } = useToast();
  const confirm = useConfirm();
  const [params, setParams] = useSearchParams();
  const active = params.get('key') || '';
  const [convos, setConvos] = useState(null);
  const [messages, setMessages] = useState([]);
  const [msg, setMsg] = useState('');
  const [busy, setBusy] = useState(false);
  const endRef = useRef(null);
  const lastAt = useRef('');

  const loadConvos = useCallback(() => AdminAPI.chats().then(setConvos).catch(() => setConvos((c) => c || [])), []);
  useEffect(() => {
    loadConvos();
    const t = setInterval(loadConvos, 8000);
    return () => clearInterval(t);
  }, [loadConvos]);

  // Thread: full load on switch, then poll for new messages every 4 s
  useEffect(() => {
    if (!active) return undefined;
    let alive = true;
    setMessages([]);
    lastAt.current = '';
    const pull = async (initial) => {
      try {
        const d = await AdminAPI.chatThread(active, initial ? undefined : lastAt.current || undefined);
        if (!alive || !d.messages.length) return;
        lastAt.current = d.messages[d.messages.length - 1].created_at;
        setMessages((m) => (initial ? d.messages : [...m, ...d.messages.filter((x) => !m.some((y) => y.id === x.id))]));
        if (initial) setConvos((c) => c?.map((x) => (x.chat_key === active ? { ...x, unread: 0 } : x)));
      } catch {
        /* polling – ignore */
      }
    };
    pull(true);
    const t = setInterval(() => pull(false), 4000);
    return () => {
      alive = false;
      clearInterval(t);
    };
  }, [active]);
  useEffect(() => {
    const el = endRef.current?.parentElement; // scroll only the message list, not the page
    if (el) el.scrollTop = el.scrollHeight;
  }, [messages]);

  const send = async (e) => {
    e.preventDefault();
    if (!msg.trim()) return;
    setBusy(true);
    try {
      const d = await AdminAPI.chatReply(active, msg.trim());
      lastAt.current = d.message.created_at;
      setMessages((m) => [...m, d.message]);
      setMsg('');
      loadConvos();
    } catch (e2) {
      showToast(e2.message, false);
    } finally {
      setBusy(false);
    }
  };
  const remove = async () => {
    if (!(await confirm({ title: 'Delete this conversation?', message: 'The customer will no longer see the chat history.', confirmText: 'Delete', danger: true }))) return;
    await AdminAPI.chatDelete(active).catch(() => {});
    setParams({}, { replace: true });
    loadConvos();
  };
  const convo = convos?.find((c) => c.chat_key === active);
  const QUICK = ['Hi! Thanks for reaching out to HEXORA TECH. How can I help with your build today?', 'Could you share your order number (e.g. HX-0421) so I can check it?', 'That part is compatible with your setup. Want me to reserve one for pick-up?', 'Your order is being prepared and will be ready for pick-up within 1–3 hours.'];

  return (
    <>
      <PageTitle title="Live chat" text="Reply to shoppers in real time. Messages refresh automatically." />
      <div className="card grid h-[calc(100vh-220px)] min-h-[480px] grid-cols-1 overflow-hidden md:grid-cols-[300px_minmax(0,1fr)]">
        <aside className={`min-h-0 flex-col border-line md:flex md:border-r ${active ? 'hidden' : 'flex'}`}>
          <p className="border-b border-line px-4 py-3 text-xs font-semibold uppercase tracking-wider text-muted">Conversations {convos && `(${convos.length})`}</p>
          <ul className="flex-1 divide-y divide-line overflow-y-auto">
            {!convos ? <Loading /> : convos.length === 0 ? <li className="px-4 py-10 text-center text-sm text-muted">No chats yet.</li> : convos.map((c) => (
              <li key={c.chat_key}>
                <button type="button" onClick={() => setParams({ key: c.chat_key }, { replace: true })} className={`flex w-full items-start gap-3 px-4 py-3 text-left hover:bg-raised ${active === c.chat_key ? 'bg-primary-soft' : ''}`}>
                  <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-raised text-sm font-semibold">{c.customer_name?.[0]?.toUpperCase() || '?'}</span>
                  <span className="min-w-0 flex-1">
                    <span className="flex items-center gap-2"><span className={`truncate text-sm ${c.unread ? 'font-semibold' : 'font-medium'}`}>{c.customer_name}</span>{c.is_guest && <span className="text-[10px] uppercase text-faint">guest</span>}<span className="ml-auto shrink-0 text-[11px] text-faint">{ago(c.last_at)}</span></span>
                    <span className="flex items-center gap-2"><span className="truncate text-xs text-muted">{c.last_sender === 'admin' && 'You: '}{c.last_sender === 'system' && 'Auto-reply: '}{c.last_message}</span>{c.unread > 0 && <span className="ml-auto rounded-full bg-primary px-1.5 text-[10px] font-bold text-on-primary">{c.unread}</span>}</span>
                  </span>
                </button>
              </li>
            ))}
          </ul>
        </aside>
        <section className={`min-h-0 flex-col md:flex ${active ? 'flex' : 'hidden'}`}>
          {!active ? (
            <div className="flex flex-1 flex-col items-center justify-center text-sm text-muted"><ChatIcon className="mb-3 h-10 w-10 text-faint" />Select a conversation to start replying.</div>
          ) : (
            <>
              <div className="flex items-center gap-3 border-b border-line px-4 py-3">
                <button type="button" onClick={() => setParams({}, { replace: true })} className="rounded-lg p-1 text-muted hover:bg-raised md:hidden" aria-label="Back to conversations"><ChevronDown className="h-5 w-5 rotate-90" /></button>
                <div className="min-w-0 flex-1"><p className="truncate font-semibold">{convo?.customer_name || 'Customer'}</p><p className="text-xs text-muted">{convo?.is_guest ? 'Guest visitor' : 'Registered customer'}</p></div>
                <button type="button" onClick={remove} className="rounded-lg p-2 text-muted hover:bg-danger-soft hover:text-danger" aria-label="Delete conversation"><TrashIcon className="h-4 w-4" /></button>
              </div>
              <div className="flex-1 space-y-2 overflow-y-auto bg-subtle/50 px-4 py-4">
                {messages.map((m) => m.sender === 'system' ? (
                  <p key={m.id} className="mx-auto max-w-[85%] rounded-lg bg-raised px-3 py-1.5 text-center text-xs text-muted">{m.message}</p>
                ) : (
                  <div key={m.id} className={`flex ${m.sender === 'admin' ? 'justify-end' : ''}`}>
                    <div className={`max-w-[80%] rounded-2xl px-3.5 py-2 text-sm ${m.sender === 'admin' ? 'rounded-br-sm bg-primary text-on-primary' : 'rounded-bl-sm border border-line bg-surface'}`}>
                      <p className="whitespace-pre-line break-words">{m.message}</p>
                      <p className={`mt-0.5 text-[10px] ${m.sender === 'admin' ? 'opacity-75' : 'text-faint'}`}>{new Date(m.created_at).toLocaleTimeString('en-PH', { hour: 'numeric', minute: '2-digit' })}</p>
                    </div>
                  </div>
                ))}
                <div ref={endRef} />
              </div>
              <div className="scrollbar-none flex gap-2 overflow-x-auto border-t border-line px-3 pt-2">
                {QUICK.map((qk) => <button key={qk} type="button" onClick={() => setMsg(qk)} className="shrink-0 rounded-full border border-line px-3 py-1 text-xs text-muted hover:bg-raised hover:text-fg">{qk.length > 38 ? `${qk.slice(0, 38)}…` : qk}</button>)}
              </div>
              <form onSubmit={send} className="flex gap-2 p-3">
                <label htmlFor="lc-msg" className="sr-only">Message</label>
                <input id="lc-msg" className="field h-11 flex-1" maxLength={1000} placeholder="Type your reply…" value={msg} onChange={(e) => setMsg(e.target.value)} autoComplete="off" />
                <button disabled={busy || !msg.trim()} className="btn btn-primary h-11 px-4" aria-label="Send"><ArrowRight className="h-4 w-4" /></button>
              </form>
            </>
          )}
        </section>
      </div>
    </>
  );
}

/* ═════════════════════════ Feedback ═════════════════════════ */
const SUBJECTS = ['General Feedback', 'Product Quality', 'Delivery Experience', 'Website Experience', 'Customer Service', 'Suggestion'];
export function Feedback() {
  const { showToast } = useToast();
  const confirm = useConfirm();
  const [rating, setRating] = useState('');
  const [subject, setSubject] = useState('');
  const [search, setSearch] = useState('');
  const q = useDebounced(search);
  const { data, error, reload } = useLoad(() => AdminAPI.feedback({ rating, subject, search: q }), [rating, subject, q], { admin: true });
  const remove = async (f) => {
    if (!(await confirm({ title: 'Delete this feedback?', confirmText: 'Delete', danger: true }))) return;
    try {
      await AdminAPI.deleteFeedback(f.id);
      showToast('Feedback deleted.', true);
      reload();
    } catch (e) {
      showToast(e.message, false);
    }
  };
  const s = data?.summary;
  return (
    <>
      <PageTitle title="Customer feedback" text="Submitted from the Contact page and My Account → Support." />
      {s && (
        <Card className="mb-6" bodyClass="grid grid-cols-1 gap-6 p-5 sm:grid-cols-[180px_minmax(0,1fr)]">
          <div className="text-center sm:border-r sm:border-line sm:pr-6">
            <p className="font-display text-4xl font-semibold">{s.count ? s.average : '–'}</p>
            <Stars value={s.average} size="h-4 w-4" />
            <p className="mt-1 text-xs text-muted">{s.count} response{s.count !== 1 ? 's' : ''}</p>
          </div>
          <ul className="space-y-1.5">
            {[5, 4, 3, 2, 1].map((n) => (
              <li key={n}>
                <button type="button" onClick={() => setRating(rating === String(n) ? '' : String(n))} className={`flex w-full items-center gap-3 rounded-md px-1 text-sm ${rating === String(n) ? 'bg-primary-soft' : 'hover:bg-raised'}`}>
                  <span className="w-10 text-muted">{n} ★</span>
                  <span className="h-2 flex-1 overflow-hidden rounded-full bg-subtle"><span className="block h-full rounded-full bg-star" style={{ width: `${s.count ? (s.breakdown[n] / s.count) * 100 : 0}%` }} /></span>
                  <span className="w-8 text-right text-muted">{s.breakdown[n]}</span>
                </button>
              </li>
            ))}
          </ul>
        </Card>
      )}
      <Toolbar>
        <SearchBox value={search} onChange={setSearch} placeholder="Search name, email or comments" />
        <Select label="Subject" value={subject} onChange={setSubject}><option value="">All subjects</option>{SUBJECTS.map((x) => <option key={x}>{x}</option>)}</Select>
        <Select label="Rating" value={rating} onChange={setRating}><option value="">All ratings</option>{[5, 4, 3, 2, 1].map((n) => <option key={n} value={n}>{n} star{n > 1 ? 's' : ''}</option>)}</Select>
      </Toolbar>
      {error && !data ? <ErrorBox error={error} /> : !data ? <Loading /> : data.feedback.length === 0 ? (
        <div className="card px-6 py-16 text-center text-sm text-muted">No feedback matches these filters.</div>
      ) : (
        <ul className="grid grid-cols-1 gap-3 lg:grid-cols-2">
          {data.feedback.map((f) => (
            <li key={f.id} className="card flex flex-col p-4">
              <div className="flex items-start gap-3">
                <div className="min-w-0 flex-1">
                  <p className="truncate font-semibold">{f.name}</p>
                  <a href={`mailto:${f.email}?subject=${encodeURIComponent(`Re: your ${f.subject} feedback · HEXORA TECH`)}`} className="truncate text-xs text-muted hover:text-primary-ink">{f.email}</a>
                </div>
                <Stars value={f.rating} />
              </div>
              <p className="mt-2"><Badge tone="neutral">{f.subject}</Badge></p>
              <p className="mt-2 flex-1 whitespace-pre-line text-sm text-muted">{f.comments}</p>
              <div className="mt-3 flex items-center justify-between border-t border-line pt-2 text-xs text-faint">
                <span>{dt(f.created_at)}{f.user_id ? ' · Registered customer' : ' · Guest'}</span>
                <button type="button" onClick={() => remove(f)} className="rounded p-1 hover:text-danger" aria-label="Delete feedback"><TrashIcon className="h-4 w-4" /></button>
              </div>
            </li>
          ))}
        </ul>
      )}
    </>
  );
}

/* ═════════════════════════ FAQs (CRUD) ═════════════════════════ */
const FAQ_CATS = ['Orders & Payment', 'Delivery & Pick-Up', 'Warranty & Returns', 'Products & Compatibility', 'Account & Support'];
export function Faqs() {
  const { showToast } = useToast();
  const confirm = useConfirm();
  const { data, error, reload } = useLoad(() => AdminAPI.faqs(), [], { admin: true });
  const [editing, setEditing] = useState(null);
  const [f, setF] = useState({ question: '', answer: '', category: FAQ_CATS[0], sort_order: 0 });
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);

  const open = (faq) => {
    setEditing(faq || 'new');
    setF(faq ? { question: faq.question, answer: faq.answer, category: faq.category, sort_order: faq.sort_order || 0 } : { question: '', answer: '', category: FAQ_CATS[0], sort_order: (data?.length || 0) + 1 });
    setErr('');
  };
  const save = async () => {
    if (f.question.trim().length < 8) return setErr('Question must be at least 8 characters.');
    if (f.answer.trim().length < 10) return setErr('Answer must be at least 10 characters.');
    setBusy(true);
    try {
      const body = { ...f, sort_order: Number(f.sort_order) || 0 };
      const d = editing === 'new' ? await AdminAPI.createFaq(body) : await AdminAPI.updateFaq(editing.id, body);
      showToast(d.message, true);
      setEditing(null);
      reload();
    } catch (e) {
      setErr(e.message);
    } finally {
      setBusy(false);
    }
  };
  const remove = async (faq) => {
    if (!(await confirm({ title: 'Delete this FAQ?', message: faq.question, confirmText: 'Delete', danger: true }))) return;
    try {
      const d = await AdminAPI.deleteFaq(faq.id);
      showToast(d.message, true);
      reload();
    } catch (e) {
      showToast(e.message, false);
    }
  };
  const cats = data ? [...new Set([...FAQ_CATS, ...data.map((x) => x.category)])].filter((c) => data.some((x) => x.category === c)) : [];

  return (
    <>
      <PageTitle title="FAQs" text="Shown on the public FAQ page, grouped by category." actions={<><a href="/faq" target="_blank" rel="noreferrer" className="btn btn-secondary h-10 px-4 text-sm">View FAQ page</a><button type="button" onClick={() => open(null)} className="btn btn-primary h-10 px-4 text-sm"><PlusIcon className="h-4 w-4" /> Add FAQ</button></>} />
      {error && !data ? <ErrorBox error={error} /> : !data ? <Loading /> : data.length === 0 ? (
        <div className="card px-6 py-16 text-center text-sm text-muted">No FAQs yet. Add the first one.</div>
      ) : (
        <div className="space-y-6">
          {cats.map((c) => (
            <Card key={c} title={c} bodyClass="">
              <ul className="divide-y divide-line">
                {data.filter((x) => x.category === c).map((x) => (
                  <li key={x.id} className="flex items-start gap-3 px-5 py-3.5">
                    <span className="mt-0.5 w-6 shrink-0 text-xs text-faint">#{x.sort_order}</span>
                    <div className="min-w-0 flex-1"><p className="font-medium">{x.question}</p><p className="mt-1 line-clamp-2 text-sm text-muted">{x.answer}</p></div>
                    <button type="button" onClick={() => open(x)} className="rounded-lg p-2 text-muted hover:bg-raised hover:text-fg" aria-label="Edit FAQ"><EditIcon className="h-4 w-4" /></button>
                    <button type="button" onClick={() => remove(x)} className="rounded-lg p-2 text-danger hover:bg-danger-soft" aria-label="Delete FAQ"><TrashIcon className="h-4 w-4" /></button>
                  </li>
                ))}
              </ul>
            </Card>
          ))}
        </div>
      )}
      <Modal open={!!editing} onClose={() => setEditing(null)} size="max-w-2xl" title={editing === 'new' ? 'Add FAQ' : 'Edit FAQ'}
        footer={<><button type="button" onClick={() => setEditing(null)} className="btn btn-secondary h-10 px-4 text-sm">Cancel</button><button type="button" onClick={save} disabled={busy} className="btn btn-primary h-10 px-4 text-sm">{busy ? 'Saving…' : 'Save FAQ'}</button></>}>
        <div className="space-y-4">
          {err && <p role="alert" className="rounded-lg border border-danger-line bg-danger-soft px-3 py-2 text-sm text-danger">{err}</p>}
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-[minmax(0,1fr)_120px]">
            <Field label="Category" htmlFor="fq-cat">
              <select id="fq-cat" className="field cursor-pointer" value={f.category} onChange={(e) => setF((x) => ({ ...x, category: e.target.value }))}>{FAQ_CATS.map((c) => <option key={c}>{c}</option>)}</select>
            </Field>
            <Field label="Order" htmlFor="fq-order"><input id="fq-order" type="number" min="0" className="field" value={f.sort_order} onChange={(e) => setF((x) => ({ ...x, sort_order: e.target.value }))} /></Field>
          </div>
          <Field label="Question" htmlFor="fq-q" required><input id="fq-q" className="field" maxLength={255} placeholder="Do you offer installment for graphics cards?" value={f.question} onChange={(e) => setF((x) => ({ ...x, question: e.target.value }))} /></Field>
          <Field label="Answer" htmlFor="fq-a" required help={`${f.answer.length}/2000`}><textarea id="fq-a" rows={6} maxLength={2000} className="field min-h-[140px] py-2.5" placeholder="Write a clear, friendly answer…" value={f.answer} onChange={(e) => setF((x) => ({ ...x, answer: e.target.value }))} /></Field>
        </div>
      </Modal>
    </>
  );
}
