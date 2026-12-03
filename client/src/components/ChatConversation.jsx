import { useCallback, useEffect, useRef, useState } from 'react';
import { SupportAPI } from '../lib/api';
import { useSession } from '../context/SessionContext';
import { ArrowRight } from './Icons';
import { site } from '../config/site';
import { useChatFiles, AttachButton, PendingFiles, MessageFiles } from './ChatAttachments';
import { subscribeLive } from '../lib/live';

const time = (d) => new Date(d).toLocaleTimeString('en-PH', { hour: 'numeric', minute: '2-digit' });

/**
 * One live-chat thread (GET/POST /api/chat): message list + composer, polling every 5 s while mounted.
 * Used by the slide-over in ChatContext and inline in My Account → Support, so both show the same conversation.
 */
export default function ChatConversation({ autoFocus = false }) {
  const { user } = useSession();
  const [messages, setMessages] = useState([]);
  const [isGuest, setGuest] = useState(!user); // signed-in customers never see the guest name field, even before the first load
  const [text, setText] = useState('');
  const [name, setName] = useState('');
  const [sending, setSending] = useState(false);
  const [error, setError] = useState('');
  const listRef = useRef(null);
  const lastAt = useRef('');
  const picker = useChatFiles();

  const merge = useCallback((incoming) => {
    if (!incoming?.length) return;
    setMessages((prev) => {
      const seen = new Set(prev.map((m) => m.id));
      const next = [...prev, ...incoming.filter((m) => !seen.has(m.id))];
      lastAt.current = next.length ? next[next.length - 1].created_at : '';
      return next;
    });
  }, []);

  // New thread when the logged-in user changes; then poll
  useEffect(() => {
    setMessages([]);
    lastAt.current = '';
    let alive = true;
    const load = () =>
      SupportAPI.chat(lastAt.current)
        .then((d) => {
          if (!alive) return;
          setGuest(d.isGuest);
          merge(d.messages);
        })
        .catch(() => {});
    load();
    const t = setInterval(load, 15000); // fallback – new messages normally arrive through the live channel
    const off = subscribeLive((topics) => (!topics || topics.has('live_chat_messages')) && load());
    return () => {
      alive = false;
      clearInterval(t);
      off();
    };
  }, [user?.id, merge]);

  useEffect(() => {
    listRef.current?.scrollTo({ top: listRef.current.scrollHeight, behavior: 'smooth' });
  }, [messages.length]);

  const send = async (e) => {
    e.preventDefault();
    const msg = text.trim();
    if ((!msg && !picker.files.length) || picker.busy) return;
    setSending(true);
    setError('');
    try {
      const d = await SupportAPI.sendChat(msg, isGuest ? name.trim() : undefined, picker.files.length ? picker.payload() : undefined);
      merge(d.messages);
      setText('');
      picker.clear();
    } catch (err) {
      setError(err.message);
    } finally {
      setSending(false);
    }
  };

  return (
    <>
      <div ref={listRef} className="flex-1 space-y-3 overflow-y-auto bg-subtle px-4 py-5" aria-live="polite">
        <div className="rounded-xl border border-line bg-surface p-4 text-sm">
          <p className="font-semibold text-fg">Hi! 👋 Need help choosing parts?</p>
          <p className="mt-1 text-muted">Ask about compatibility, stock, orders or warranty. For order concerns, include your order number (e.g. HX-0421) – you can attach photos or a PDF with the 📎 button.</p>
        </div>
        {messages.map((m) => {
          const mine = m.sender === 'customer';
          const sys = m.sender === 'system';
          return (
            <div key={m.id} className={`flex ${mine ? 'justify-end' : 'justify-start'}`}>
              <div className={`max-w-[85%] rounded-2xl px-3.5 py-2.5 text-sm ${mine ? 'rounded-br-md bg-primary text-on-primary' : sys ? 'border border-dashed border-line bg-surface text-muted' : 'rounded-bl-md border border-line bg-surface text-fg'}`}>
                {!mine && <p className="mb-0.5 text-[11px] font-semibold text-primary-ink">{sys ? 'HEXORA TECH' : m.admin_name || 'HEXORA Support'}</p>}
                {m.message && <p className="whitespace-pre-wrap break-words">{m.message}</p>}
                <MessageFiles files={m.attachments} mine={mine} />
                <p className={`mt-1 text-[10px] ${mine ? 'text-on-primary/70' : 'text-faint'}`}>{time(m.created_at)}</p>
              </div>
            </div>
          );
        })}
      </div>

      <form onSubmit={send} className="space-y-2 border-t border-line p-4">
        {isGuest && (
          <input className="field h-10 text-sm" placeholder="Your name (optional)" value={name} onChange={(e) => setName(e.target.value)} maxLength={60} aria-label="Your name" />
        )}
        {error && <p className="text-xs text-danger" role="alert">{error}</p>}
        <PendingFiles picker={picker} />
        <div className="flex gap-2">
          <AttachButton picker={picker} disabled={sending} />
          <label htmlFor="chat-input" className="sr-only">Message</label>
          <textarea
            id="chat-input"
            rows={1}
            className="field min-h-[44px] flex-1 resize-none py-2.5 text-sm"
            placeholder="Type your message…"
        autoFocus={autoFocus}
            value={text}
            maxLength={1000}
            onChange={(e) => setText(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter' && !e.shiftKey) send(e);
            }}
          />
          <button disabled={sending || picker.busy || (!text.trim() && !picker.files.length)} className="btn btn-primary h-11 w-11 shrink-0 p-0" aria-label="Send message"><ArrowRight className="h-5 w-5" /></button>
        </div>
        <p className="text-[11px] text-faint">Prefer a call? {site.phone} · Replies may take a few minutes outside peak hours.</p>
      </form>
    </>
  );
}
