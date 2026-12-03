import { useEffect, useState } from 'react';
import { Link, Navigate, useSearchParams } from 'react-router-dom';
import ChatConversation from '../../components/ChatConversation';
import { SupportAPI } from '../../lib/api';
import FeedbackForm from '../../components/support/FeedbackForm';
import { TabHeader } from './AccountLayout';
import { BoxIcon, ChatIcon, StarIcon, ArrowRight, ChevronRight } from '../../components/Icons';

const SECTIONS = [
  { id: 'chat', label: 'Live chat', icon: ChatIcon },
  { id: 'feedback', label: 'Feedback', icon: StarIcon },
];

/** Dashboard → Support: live chat (with file attachments) and feedback. Returns/refunds live in My Purchases → Returns. */
export default function SupportTab() {
  const [params, setParams] = useSearchParams();
  const initial = params.get('section');
  const [section, setSection] = useState(SECTIONS.some((s) => s.id === initial) ? initial : 'chat');
  // Returns live in My Purchases → Returns (one workflow); keep old links working.
  if (params.get('new') === 'return' || params.get('section') === 'returns') return <Navigate to="/account/orders?tab=returns" replace />;
  // tickets and request history were removed – old links land on live chat
  if (params.get('new') === 'ticket' || ['tickets', 'history'].includes(params.get('section'))) return <Navigate to="/account/support" replace />;
  const go = (id) => {
    setSection(id);
    setParams(id === 'chat' ? {} : { section: id }, { replace: true });
  };
  return (
    <>
      <TabHeader title="Support" text="Questions about an order, a part or a warranty? Chat with us – we reply daily, 9:00 AM – 8:00 PM." />
      <Link to="/account/orders?tab=returns" className="mb-5 flex items-center gap-3 rounded-xl border border-accent-soft-line bg-accent-soft px-4 py-3 text-sm text-accent-ink hover:opacity-90">
        <BoxIcon className="h-5 w-5 shrink-0" />
        <span className="flex-1"><b>Returns & refunds</b> are handled in My Purchases → Returns, where you can follow every step.</span>
        <ChevronRight className="h-4 w-4 shrink-0" />
      </Link>
      <div className="mb-6 flex gap-2 overflow-x-auto pb-1" role="tablist">
        {SECTIONS.map((s) => (
          <button key={s.id} role="tab" aria-selected={section === s.id} onClick={() => go(s.id)} className={`flex shrink-0 items-center gap-2 whitespace-nowrap rounded-full border px-4 py-2 text-sm font-medium transition-colors ${section === s.id ? 'border-primary bg-primary text-on-primary' : 'border-line bg-surface text-muted hover:text-fg'}`}>
            <s.icon className="h-4 w-4" /> {s.label}
          </button>
        ))}
      </div>
      {section === 'chat' && <ChatCard />}
      {section === 'feedback' && (
        <div className="card p-5 sm:p-6">
          <h2 className="mb-1 text-lg font-semibold">Send us your feedback</h2>
          <p className="mb-5 text-sm text-muted">Tell us how we're doing. Your rating helps other gamers and builders too.</p>
          <FeedbackForm />
        </div>
      )}
    </>
  );
}

/* ───────── Live chat ───────── */
/** No conversation yet → “Start live chat” button. Once a conversation exists (or is started) the thread shows in its place. */
function ChatCard() {
  const [state, setState] = useState('loading'); // loading | empty | chat
  useEffect(() => {
    let alive = true;
    SupportAPI.chat('')
      .then((d) => alive && setState(d.messages?.length ? 'chat' : 'empty'))
      .catch(() => alive && setState('empty'));
    return () => {
      alive = false;
    };
  }, []);
  if (state === 'loading') return <div className="card h-[520px] animate-pulse" aria-busy="true" aria-label="Loading chat" />;
  if (state === 'chat') {
    return (
      <div className="card flex h-[560px] max-h-[75vh] flex-col overflow-hidden">
        <div className="flex items-center gap-3 border-b border-line px-5 py-3.5">
          <span className="flex h-9 w-9 items-center justify-center rounded-full bg-primary-soft text-primary"><ChatIcon className="h-[18px] w-[18px]" /></span>
          <div>
            <h2 className="text-sm font-semibold">Chat with a PC specialist</h2>
            <p className="text-xs text-muted">Daily 9:00 AM – 8:00 PM · saved to your account</p>
          </div>
        </div>
        <ChatConversation autoFocus />
      </div>
    );
  }
  return (
    <div className="card flex flex-col items-center px-6 py-12 text-center">
      <span className="flex h-14 w-14 items-center justify-center rounded-full bg-primary-soft text-primary"><ChatIcon className="h-7 w-7" /></span>
      <h2 className="mt-4 text-lg font-semibold">Chat with a PC specialist</h2>
      <p className="mt-1 max-w-md text-sm text-muted">Ask about compatibility, stock, your order or warranty. We're online daily from 9:00 AM to 8:00 PM, and your conversation is saved to your account.</p>
      <button type="button" onClick={() => setState('chat')} className="btn btn-primary mt-6 h-11 px-6">Start live chat <ArrowRight className="h-4 w-4" /></button>
    </div>
  );
}
