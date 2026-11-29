import { useEffect, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { SupportAPI } from '../../lib/api';
import { useLoad } from '../../lib/useLoad';
import { useToast } from '../../context/ToastContext';
import { useChat } from '../../context/ChatContext';
import { Spinner } from '../../components/PageHeader';
import { Field, ImagePicker } from '../../components/form/Fields';
import FeedbackForm from '../../components/support/FeedbackForm';
import { TabHeader } from './AccountLayout';
import { WrenchIcon, BoxIcon, ChatIcon, StarIcon, ClockIcon, PlusIcon, ArrowRight, ChevronRight } from '../../components/Icons';

const SECTIONS = [
  { id: 'tickets', label: 'Tickets', icon: WrenchIcon },
  { id: 'returns', label: 'Returns & refunds', icon: BoxIcon },
  { id: 'chat', label: 'Live chat', icon: ChatIcon },
  { id: 'feedback', label: 'Feedback', icon: StarIcon },
  { id: 'history', label: 'Request history', icon: ClockIcon },
];
const TONE = {
  open: 'bg-primary-soft text-primary-ink', in_progress: 'bg-warning/15 text-warning', resolved: 'bg-success-soft text-success', closed: 'bg-raised text-muted',
  pending: 'bg-warning/15 text-warning', approved: 'bg-primary-soft text-primary-ink', denied: 'bg-danger-soft text-danger', refunded: 'bg-success-soft text-success',
};
export const Pill = ({ status }) => <span className={`inline-flex rounded-full px-2.5 py-0.5 text-xs font-semibold capitalize ${TONE[status] || 'bg-raised text-muted'}`}>{String(status).replace('_', ' ')}</span>;
const dt = (d) => new Date(d).toLocaleString('en-PH', { month: 'short', day: 'numeric', year: 'numeric', hour: 'numeric', minute: '2-digit' });

/** Dashboard → Support: tickets, returns/refunds, live chat, feedback, request history. */
export default function SupportTab() {
  const [params, setParams] = useSearchParams();
  const initial = params.get('new') === 'ticket' ? 'tickets' : params.get('new') === 'return' ? 'returns' : params.get('section');
  const [section, setSection] = useState(SECTIONS.some((s) => s.id === initial) ? initial : 'tickets');
  const go = (id) => {
    setSection(id);
    setParams(id === 'tickets' ? {} : { section: id }, { replace: true });
  };
  return (
    <>
      <TabHeader title="Support" text="Get help with orders, warranty claims and returns. Our team replies daily, 9:00 AM – 8:00 PM." />
      <div className="mb-6 flex gap-2 overflow-x-auto pb-1" role="tablist">
        {SECTIONS.map((s) => (
          <button key={s.id} role="tab" aria-selected={section === s.id} onClick={() => go(s.id)} className={`flex shrink-0 items-center gap-2 whitespace-nowrap rounded-full border px-4 py-2 text-sm font-medium transition-colors ${section === s.id ? 'border-primary bg-primary text-on-primary' : 'border-line bg-surface text-muted hover:text-fg'}`}>
            <s.icon className="h-4 w-4" /> {s.label}
          </button>
        ))}
      </div>
      {section === 'tickets' && <Tickets startNew={params.get('new') === 'ticket'} />}
      {section === 'returns' && <Returns startNew={params.get('new') === 'return'} />}
      {section === 'chat' && <ChatCard />}
      {section === 'feedback' && (
        <div className="card p-5 sm:p-6">
          <h2 className="mb-1 text-lg font-semibold">Send us your feedback</h2>
          <p className="mb-5 text-sm text-muted">Tell us how we're doing. Your rating helps other gamers and builders too.</p>
          <FeedbackForm />
        </div>
      )}
      {section === 'history' && <History onOpen={go} />}
    </>
  );
}

/* ───────── Tickets ───────── */
const TICKET_CATEGORIES = ['Order Issue', 'Delivery Concern', 'Payment Concern', 'Product Inquiry', 'Warranty Claim', 'Technical Support', 'Account Concern', 'Other'];

function Tickets({ startNew }) {
  const { showToast } = useToast();
  const { data: tickets, reload } = useLoad(() => SupportAPI.tickets());
  const [creating, setCreating] = useState(startNew);
  const [openId, setOpenId] = useState(null);
  const [form, setForm] = useState({ subject: '', category: '', priority: 'medium', order_number: '', issue_description: '', attachment: '' });
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');

  const submit = async (e) => {
    e.preventDefault();
    if (form.subject.trim().length < 5) return setErr('Please enter a subject (at least 5 characters).');
    if (!form.category) return setErr('Please choose a category.');
    if (form.issue_description.trim().length < 20) return setErr('Please describe the issue in at least 20 characters.');
    setBusy(true);
    setErr('');
    try {
      const d = await SupportAPI.createTicket(form);
      showToast(d.message, true, 'Ticket submitted');
      setCreating(false);
      setForm({ subject: '', category: '', priority: 'medium', order_number: '', issue_description: '', attachment: '' });
      reload();
    } catch (e2) {
      setErr(e2.message);
    } finally {
      setBusy(false);
    }
  };

  if (openId) return <TicketThread id={openId} onBack={() => { setOpenId(null); reload(); }} />;
  if (!tickets) return <Spinner label="Loading tickets…" />;
  const set = (k) => (e) => setForm((f) => ({ ...f, [k]: e.target.value }));

  return (
    <div className="space-y-5">
      {creating ? (
        <form onSubmit={submit} noValidate className="card p-5 sm:p-6">
          <h2 className="mb-1 text-lg font-semibold">Submit a support ticket</h2>
          <p className="mb-5 text-sm text-muted">For order problems, warranty claims or technical help with your parts.</p>
          {err && <p role="alert" className="mb-4 rounded-lg border border-danger-line bg-danger-soft px-3 py-2 text-sm text-danger">{err}</p>}
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <Field label="Subject" htmlFor="tk-subject" className="sm:col-span-2" required>
              <input id="tk-subject" className="field" maxLength={150} placeholder="e.g. RTX 4060 shows no display after installation" value={form.subject} onChange={set('subject')} />
            </Field>
            <Field label="Category" htmlFor="tk-cat" required>
              <select id="tk-cat" className="field cursor-pointer" value={form.category} onChange={set('category')}>
                <option value="">Select a category</option>
                {TICKET_CATEGORIES.map((c) => <option key={c}>{c}</option>)}
              </select>
            </Field>
            <Field label="Priority" htmlFor="tk-pri">
              <select id="tk-pri" className="field cursor-pointer" value={form.priority} onChange={set('priority')}>
                <option value="low">Low: general question</option>
                <option value="medium">Medium: needs attention</option>
                <option value="high">High: order or item not working</option>
              </select>
            </Field>
            <Field label="Order number (optional)" htmlFor="tk-order" className="sm:col-span-2" help="Link the ticket to an order so we can check it right away.">
              <input id="tk-order" className="field font-mono" maxLength={40} placeholder="HX-0421" value={form.order_number} onChange={(e) => setForm((f) => ({ ...f, order_number: e.target.value.toUpperCase() }))} />
            </Field>
            <Field label="Describe the issue" htmlFor="tk-desc" className="sm:col-span-2" help={`${form.issue_description.length}/3000 · Include your PC specs if it's a compatibility or performance issue.`} required>
              <textarea id="tk-desc" rows={5} maxLength={3000} className="field min-h-[120px] py-2.5" placeholder="What happened, when it started, and what you've already tried." value={form.issue_description} onChange={set('issue_description')} />
            </Field>
            <Field label="Attachment (optional)" className="sm:col-span-2">
              <ImagePicker value={form.attachment} onChange={(attachment) => setForm((f) => ({ ...f, attachment }))} onError={setErr} label="Attach photo / screenshot" />
            </Field>
          </div>
          <div className="mt-5 flex justify-end gap-2">
            <button type="button" onClick={() => setCreating(false)} className="btn btn-secondary h-10 px-4 text-sm">Cancel</button>
            <button disabled={busy} className="btn btn-primary h-10 px-5 text-sm">{busy ? 'Submitting…' : 'Submit ticket'}</button>
          </div>
        </form>
      ) : (
        <div className="flex justify-end"><button type="button" onClick={() => setCreating(true)} className="btn btn-primary h-10 px-4 text-sm"><PlusIcon className="h-4 w-4" /> New ticket</button></div>
      )}
      {tickets.length === 0 ? (
        !creating && <p className="card px-6 py-12 text-center text-sm text-muted">No tickets yet. Need help with an order or a part? Submit a ticket and we'll get back to you within 24 hours.</p>
      ) : (
        <ul className="card divide-y divide-line">
          {tickets.map((t) => (
            <li key={t.id}>
              <button type="button" onClick={() => setOpenId(t.id)} className="flex w-full items-center gap-4 px-5 py-4 text-left hover:bg-raised">
                <div className="min-w-0 flex-1">
                  <p className="font-mono text-xs text-muted">{t.ticket_number} · {t.category}</p>
                  <p className="truncate font-medium">{t.subject}</p>
                  <p className="text-xs text-faint">Updated {dt(t.updated_at)} · {t.replies?.length || 0} {(t.replies?.length || 0) === 1 ? 'reply' : 'replies'}</p>
                </div>
                <Pill status={t.status} />
                <ChevronRight className="h-4 w-4 text-faint" />
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

function TicketThread({ id, onBack }) {
  const { showToast } = useToast();
  const { data: t, setData } = useLoad(() => SupportAPI.ticket(id), [id]);
  const [msg, setMsg] = useState('');
  const [busy, setBusy] = useState(false);
  if (!t) return <Spinner label="Loading ticket…" />;

  const act = async (fn, okMsg) => {
    setBusy(true);
    try {
      const d = await fn();
      setData(d.ticket);
      if (okMsg) showToast(d.message, true);
      return true;
    } catch (e) {
      showToast(e.message, false);
      return false;
    } finally {
      setBusy(false);
    }
  };
  const reply = async (e) => {
    e.preventDefault();
    if (msg.trim().length < 2) return;
    if (await act(() => SupportAPI.replyTicket(id, msg.trim()))) setMsg('');
  };
  const closed = t.status === 'closed';

  return (
    <div className="card p-5 sm:p-6">
      <button type="button" onClick={onBack} className="mb-4 text-sm font-medium text-primary-ink hover:text-primary-hover">← All tickets</button>
      <div className="mb-5 flex flex-wrap items-start justify-between gap-3 border-b border-line pb-5">
        <div>
          <p className="font-mono text-xs text-muted">{t.ticket_number} · {t.category} · {t.priority.charAt(0).toUpperCase() + t.priority.slice(1)} priority{t.order_number && ` · Order ${t.order_number}`}</p>
          <h2 className="mt-1 text-lg font-semibold">{t.subject}</h2>
        </div>
        <div className="flex items-center gap-2">
          <Pill status={t.status} />
          {closed ? (
            <button disabled={busy} onClick={() => act(() => SupportAPI.reopenTicket(id), true)} className="btn btn-secondary h-9 px-3 text-sm">Reopen</button>
          ) : (
            <button disabled={busy} onClick={() => act(() => SupportAPI.closeTicket(id), true)} className="btn btn-secondary h-9 px-3 text-sm">Close ticket</button>
          )}
        </div>
      </div>
      <ol className="space-y-4">
        <li className="rounded-xl bg-subtle p-4 text-sm">
          <p className="mb-1 text-xs font-semibold text-muted">You · {dt(t.created_at)}</p>
          <p className="whitespace-pre-wrap">{t.issue_description}</p>
          {t.attachment_path && <a href={t.attachment_path} target="_blank" rel="noreferrer"><img src={t.attachment_path} alt="Attachment" className="mt-3 max-h-48 rounded-lg border border-line" /></a>}
        </li>
        {(t.replies || []).map((r) => (
          <li key={r._id || r.id || r.created_at} className={`rounded-xl p-4 text-sm ${r.sender_type === 'admin' ? 'border border-primary-soft-line bg-primary-soft/50' : 'bg-subtle'}`}>
            <p className="mb-1 text-xs font-semibold text-muted">{r.sender_type === 'admin' ? 'HEXORA Support' : 'You'} · {dt(r.created_at)}</p>
            <p className="whitespace-pre-wrap">{r.message}</p>
          </li>
        ))}
      </ol>
      {!closed && (
        <form onSubmit={reply} className="mt-5 flex flex-col gap-2 sm:flex-row">
          <label htmlFor="tk-reply" className="sr-only">Reply</label>
          <textarea id="tk-reply" rows={2} maxLength={2000} className="field flex-1 py-2.5" placeholder="Write a reply…" value={msg} onChange={(e) => setMsg(e.target.value)} />
          <button disabled={busy || msg.trim().length < 2} className="btn btn-primary h-11 px-5 text-sm sm:self-end">Send reply</button>
        </form>
      )}
    </div>
  );
}

/* ───────── Returns & refunds ───────── */
const CONDITIONS = ['Unopened', 'Opened – like new', 'Used', 'Damaged'];

function Returns({ startNew }) {
  const { showToast } = useToast();
  const { data: list, reload } = useLoad(() => SupportAPI.returns());
  const { data: elig } = useLoad(() => SupportAPI.returnEligible());
  const [creating, setCreating] = useState(startNew);
  const [form, setForm] = useState({ order_number: '', product_id: '', request_type: 'replacement', reason_category: '', reason: '', product_condition: 'Opened – like new', photo: '' });
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  useEffect(() => {
    setErr('');
  }, [creating]);

  if (!list || !elig) return <Spinner label="Loading requests…" />;
  const order = elig.orders.find((o) => o.order_number === form.order_number);
  const set = (k) => (e) => setForm((f) => ({ ...f, [k]: e.target.value }));

  const submit = async (e) => {
    e.preventDefault();
    if (!form.order_number || !form.product_id) return setErr('Please choose the order and product.');
    if (!form.reason_category) return setErr('Please choose a reason.');
    if (form.reason.trim().length < 15) return setErr('Please describe the problem (at least 15 characters).');
    setBusy(true);
    setErr('');
    try {
      const d = await SupportAPI.createReturn({ ...form, product_id: Number(form.product_id) });
      showToast(d.message, true, 'Request submitted');
      setCreating(false);
      setForm((f) => ({ ...f, order_number: '', product_id: '', reason_category: '', reason: '', photo: '' }));
      reload();
    } catch (e2) {
      setErr(e2.message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-5">
      <div className="rounded-xl border border-line bg-subtle p-4 text-sm text-muted">
        <span className="font-semibold text-fg">{elig.windowDays}-day return policy:</span> request a replacement, return or refund within {elig.windowDays} days of delivery for defective, damaged, wrong or incomplete items. Change-of-mind returns must be unopened. After {elig.windowDays} days, submit a <em>Warranty Claim</em> ticket instead.
      </div>
      {creating ? (
        <form onSubmit={submit} noValidate className="card p-5 sm:p-6">
          <h2 className="mb-5 text-lg font-semibold">Return & refund request</h2>
          {err && <p role="alert" className="mb-4 rounded-lg border border-danger-line bg-danger-soft px-3 py-2 text-sm text-danger">{err}</p>}
          {elig.orders.length === 0 ? (
            <p className="text-sm text-muted">You have no delivered orders within the {elig.windowDays}-day return window.</p>
          ) : (
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <Field label="Order" htmlFor="rr-order" required>
                <select id="rr-order" className="field cursor-pointer" value={form.order_number} onChange={(e) => setForm((f) => ({ ...f, order_number: e.target.value, product_id: '' }))}>
                  <option value="">Select an order</option>
                  {elig.orders.map((o) => <option key={o.order_number} value={o.order_number}>{o.order_number} · {new Date(o.created_at).toLocaleDateString('en-PH')}</option>)}
                </select>
              </Field>
              <Field label="Product" htmlFor="rr-product" required>
                <select id="rr-product" className="field cursor-pointer" value={form.product_id} onChange={set('product_id')} disabled={!order}>
                  <option value="">{order ? 'Select a product' : 'Select an order first'}</option>
                  {order?.items.map((i) => <option key={i.product_id} value={i.product_id}>{i.product_name}</option>)}
                </select>
              </Field>
              <Field label="Request type" className="sm:col-span-2" required>
                <div className="grid grid-cols-3 gap-2" role="radiogroup">
                  {[['replacement', 'Replacement'], ['return', 'Return'], ['refund', 'Refund']].map(([v, l]) => (
                    <button key={v} type="button" role="radio" aria-checked={form.request_type === v} onClick={() => setForm((f) => ({ ...f, request_type: v }))} className={`rounded-lg border px-3 py-2.5 text-sm font-medium ${form.request_type === v ? 'border-primary bg-primary-soft text-primary-ink' : 'border-line hover:bg-raised'}`}>{l}</button>
                  ))}
                </div>
              </Field>
              <Field label="Reason" htmlFor="rr-reason" required>
                <select id="rr-reason" className="field cursor-pointer" value={form.reason_category} onChange={set('reason_category')}>
                  <option value="">Select a reason</option>
                  {elig.reasons.map((r) => <option key={r}>{r}</option>)}
                </select>
              </Field>
              <Field label="Item condition" htmlFor="rr-cond">
                <select id="rr-cond" className="field cursor-pointer" value={form.product_condition} onChange={set('product_condition')}>
                  {CONDITIONS.map((c) => <option key={c}>{c}</option>)}
                </select>
              </Field>
              <Field label="Details" htmlFor="rr-details" className="sm:col-span-2" help="e.g. “Fans spin but no display on two monitors; tested on another PC.”" required>
                <textarea id="rr-details" rows={4} maxLength={2000} className="field min-h-[100px] py-2.5" placeholder="Describe the problem and how you tested it." value={form.reason} onChange={set('reason')} />
              </Field>
              <Field label="Photo of the item / damage (optional)" className="sm:col-span-2">
                <ImagePicker value={form.photo} onChange={(photo) => setForm((f) => ({ ...f, photo }))} onError={setErr} label="Upload photo" />
              </Field>
            </div>
          )}
          <div className="mt-5 flex justify-end gap-2">
            <button type="button" onClick={() => setCreating(false)} className="btn btn-secondary h-10 px-4 text-sm">Cancel</button>
            {elig.orders.length > 0 && <button disabled={busy} className="btn btn-primary h-10 px-5 text-sm">{busy ? 'Submitting…' : 'Submit request'}</button>}
          </div>
        </form>
      ) : (
        <div className="flex justify-end"><button type="button" onClick={() => setCreating(true)} className="btn btn-primary h-10 px-4 text-sm"><PlusIcon className="h-4 w-4" /> New request</button></div>
      )}
      {list.length === 0 ? (
        !creating && <p className="card px-6 py-12 text-center text-sm text-muted">No return or refund requests yet.</p>
      ) : (
        <ul className="card divide-y divide-line">
          {list.map((r) => (
            <li key={r.id} className="flex flex-col gap-2 px-5 py-4 sm:flex-row sm:items-center">
              <div className="min-w-0 flex-1">
                <p className="font-mono text-xs text-muted">{r.request_number} · Order {r.order_number} · <span className="capitalize">{r.request_type}</span></p>
                <p className="truncate font-medium">{r.product_name}</p>
                <p className="text-xs text-faint">{r.reason_category} · {dt(r.created_at)}</p>
                {r.admin_note && <p className="mt-1.5 rounded-lg bg-subtle px-3 py-2 text-xs"><span className="font-semibold">HEXORA:</span> {r.admin_note}</p>}
              </div>
              <Pill status={r.status} />
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

/* ───────── Live chat ───────── */
function ChatCard() {
  const chat = useChat();
  return (
    <div className="card flex flex-col items-center px-6 py-12 text-center">
      <span className="flex h-14 w-14 items-center justify-center rounded-full bg-primary-soft text-primary"><ChatIcon className="h-7 w-7" /></span>
      <h2 className="mt-4 text-lg font-semibold">Chat with a PC specialist</h2>
      <p className="mt-1 max-w-md text-sm text-muted">Ask about compatibility, stock, your order or warranty. We're online daily from 9:00 AM to 8:00 PM, and your conversation is saved to your account.</p>
      <button type="button" onClick={chat.open} className="btn btn-primary mt-6 h-11 px-6">Start live chat <ArrowRight className="h-4 w-4" /></button>
    </div>
  );
}

/* ───────── History ───────── */
const KIND = { ticket: ['Ticket', WrenchIcon, 'tickets'], return: ['Return', BoxIcon, 'returns'], feedback: ['Feedback', StarIcon, 'feedback'], chat: ['Live chat', ChatIcon, 'chat'] };

function History({ onOpen }) {
  const { data } = useLoad(() => SupportAPI.history());
  const [kind, setKind] = useState('all');
  if (!data) return <Spinner label="Loading history…" />;
  const shown = data.filter((h) => kind === 'all' || h.kind === kind);
  return (
    <div className="card">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-line px-5 py-3">
        <h2 className="font-semibold">All requests</h2>
        <select aria-label="Filter requests" className="field h-9 w-auto cursor-pointer text-sm" value={kind} onChange={(e) => setKind(e.target.value)}>
          <option value="all">All types</option>
          <option value="ticket">Tickets</option>
          <option value="return">Returns & refunds</option>
          <option value="feedback">Feedback</option>
          <option value="chat">Live chat</option>
        </select>
      </div>
      {shown.length === 0 ? (
        <p className="px-6 py-12 text-center text-sm text-muted">No requests yet.</p>
      ) : (
        <ul className="divide-y divide-line">
          {shown.map((h, i) => {
            const [label, Icon, target] = KIND[h.kind] || ['Request', ClockIcon, 'tickets'];
            return (
              <li key={`${h.kind}-${h.ref || i}`}>
                <button type="button" onClick={() => onOpen(target)} className="flex w-full items-center gap-4 px-5 py-4 text-left hover:bg-raised">
                  <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-subtle text-muted"><Icon className="h-[18px] w-[18px]" /></span>
                  <div className="min-w-0 flex-1">
                    <p className="text-xs text-muted">{label}{h.ref ? ` · ${h.ref}` : ''} · {dt(h.date)}</p>
                    <p className="truncate font-medium">{h.title}</p>
                    {h.meta && <p className="truncate text-xs text-faint">{h.meta}</p>}
                  </div>
                  {['open', 'in_progress', 'resolved', 'closed', 'pending', 'approved', 'denied', 'refunded'].includes(h.status) ? <Pill status={h.status} /> : <span className="text-xs text-muted">{h.status}</span>}
                </button>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
