import { useEffect, useState } from 'react';
import { Outlet, useLocation } from 'react-router-dom';
import Header from './Header';
import Footer from './Footer';
import { ChatIcon, CheckBadgeIcon, AlertIcon, CloseIcon } from './Icons';
import { site } from '../config/site';
import { useChat } from '../context/ChatContext';

/** App shell: announcement bar → sticky header → flash message → page → footer. */
export default function Layout() {
  const location = useLocation();
  const [flash, setFlash] = useState(null);
  const chat = useChat();

  // Equivalent of Laravel's session('success') / session('error') flash messages
  useEffect(() => {
    // (login page renders its own alert inside the card)
    setFlash(location.pathname === '/login' ? null : location.state?.flash ?? null);
    window.scrollTo(0, 0);
  }, [location.pathname, location.key]); // eslint-disable-line react-hooks/exhaustive-deps

  const err = flash?.type === 'error';

  return (
    <div className="flex min-h-screen flex-col bg-canvas">
      <a href="#main" className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-[100] focus:rounded-lg focus:bg-primary focus:px-4 focus:py-2 focus:text-on-primary">
        Skip to content
      </a>
      <div className="bg-midnight text-silver dark:bg-[#0b1218]">
        <div className="container-page flex h-9 items-center justify-center gap-6 text-xs font-medium">
          {site.announcement.map((a, i) => (
            <span key={a} className={`items-center gap-6 ${i === 0 ? 'flex' : 'hidden md:flex'}`}>
              {i > 0 && <span className="h-1 w-1 rounded-full bg-electric/70" aria-hidden="true" />}
              {a}
            </span>
          ))}
        </div>
      </div>
      <Header />
      <main id="main" className="flex-1">
        {flash && (
          <div className="container-page pt-5">
            <div
              role={err ? 'alert' : 'status'}
              className={`flex items-center gap-3 rounded-xl border px-4 py-3 text-sm ${err ? 'border-danger-line bg-danger-soft text-danger' : 'border-primary-soft-line bg-primary-soft text-fg'}`}
            >
              {err ? <AlertIcon className="h-5 w-5 shrink-0" /> : <CheckBadgeIcon className="h-5 w-5 shrink-0 text-primary" />}
              <span className="flex-1">{flash.message}</span>
              <button onClick={() => setFlash(null)} className="rounded-md p-1 opacity-60 transition-opacity hover:opacity-100" aria-label="Dismiss">
                <CloseIcon className="h-4 w-4" />
              </button>
            </div>
          </div>
        )}
        <Outlet />
      </main>
      <Footer reserveChatSpace={location.pathname === '/'} />
      {location.pathname === '/' && (
        <button
          type="button"
          onClick={chat.open}
          className="fixed bottom-6 right-6 z-40 flex items-center gap-2.5 rounded-full border border-line bg-surface px-4 py-3 text-sm font-medium text-fg shadow-float transition-colors hover:border-primary-soft-line hover:text-primary-ink"
          aria-label="Chat with us"
        >
          <ChatIcon className="h-5 w-5 text-primary" />
          <span className="hidden md:inline">Chat with us</span>
        </button>
      )}
    </div>
  );
}
