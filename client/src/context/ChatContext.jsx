import { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { ChatIcon, CloseIcon } from '../components/Icons';
import ChatConversation from '../components/ChatConversation';

const ChatContext = createContext({ open: () => {}, close: () => {} });

/** Live chat slide-over. The thread itself (messages, polling every 5 s, composer) is <ChatConversation />. Guests can chat too. */
export function ChatProvider({ children }) {
  const [isOpen, setOpen] = useState(false);

  useEffect(() => {
    if (!isOpen) return undefined;
    const onKey = (e) => e.key === 'Escape' && setOpen(false);
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [isOpen]);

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

            <ChatConversation />
          </section>
        </div>
      )}
    </ChatContext.Provider>
  );
}

export const useChat = () => useContext(ChatContext);
