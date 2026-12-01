import { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import { SupportAPI } from '../lib/api';
import { useSession } from './SessionContext';
import { ChatIcon, CloseIcon, ArrowRight } from '../components/Icons';
import { site } from '../config/site';
import { useChatFiles, AttachButton, PendingFiles, MessageFiles } from '../components/ChatAttachments';

const ChatContext = createContext({ open: () => {}, close: () => {} });

const time = (d) => new Date(d).toLocaleTimeString('en-PH', { hour: 'numeric', minute: '2-digit' });

/** Live chat slide-over (GET/POST /api/chat). Polls every 5 s while open. Guests can chat too. */
export function ChatProvider({ children }) {
  const { user } = useSession();
  const [isOpen, setOpen] = useState(false);
  const [messages, setMessages] = useState([]);
  const [isGuest, setGuest] = useState(true);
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

  // Reset the thread when the logged-in user changes
  useEffect(() => {
    setMessages([]);
    lastAt.current = '';
  }, [user?.id]);

  useEffect(() => {
    if (!isOpen) return undefined;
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
    const t = setInterval(load, 5000);
    return () => {
      alive = false;
      clearInterval(t);
    };
  }, [isOpen, merge]);

  useEffect(() => {
    listRef.current?.scrollTo({ top: listRef.current.scrollHeight, behavior: 'smooth' });
  }, [messages.length, isOpen]);

  useEffect(() => {
    if (!isOpen) return undefined;
    const onKey = (e) => e.key === 'Escape' && setOpen(false);
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [isOpen]);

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

  const open = useCallback(() => setOpen(true), []);
  const close = useCallback(() => setOpen(false), []);

  return (
    <ChatContext.Provider value={{ open, close, isOpen }}>
      {children}
      {isOpen && (
        <div className="fixed inset-0 z-[70] flex justify-end bg-overlay/40" onClick={close}>
          <section
            role="dialog"
            aria-modal="true"
            aria-labelledby="chat-title"
            className="flex h-full w-full max-w-md flex-col border-l border-line bg-surface shadow-float"
            onClick={(e) => e.stopPropagation()}
          >
            <header className="flex items-center gap-3 border-b border-line bg-midnight px-5 py-4 text-white dark:bg-[#0b1218]">
              <span className="flex h-10 w-10 items-center justify-center rounded-full bg-electric/20 text-electric"><ChatIcon className="h-5 w-5" /></span>
              <div className="flex-1">
                <h2 id="chat-title" className="font-display text-base font-semibold text-white">HEXORA Live Chat</h2>
                <p className="flex items-center gap-1.5 text-xs text-silver"><span className="h-2 w-2 rounded-full bg-success" /> PC specialists · Daily 9:00 AM – 8:00 PM</p>
              </div>
              <button onClick={close} className="rounded-lg p-2 text-silver hover:bg-white/10 hover:text-white" aria-label="Close chat"><CloseIcon className="h-5 w-5" /></button>
            </header>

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
          </section>
        </div>
      )}
    </ChatContext.Provider>
  );
}

export const useChat = () => useContext(ChatContext);
