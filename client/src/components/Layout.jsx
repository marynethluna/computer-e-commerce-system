import { useEffect, useState } from 'react';
import { Outlet, useLocation } from 'react-router-dom';
import Header from './Header';
import Footer from './Footer';
import { CheckBadgeIcon, AlertIcon, CloseIcon } from './Icons';
import { useSession } from '../context/SessionContext';
import { getTabRole, setTabRole } from '../lib/tabRole';

/** App shell: sticky header → flash message → page → footer. */
export default function Layout() {
  const location = useLocation();
  const [flash, setFlash] = useState(null);
  const { loading, isLoggedIn } = useSession();

  // This tab is used as the customer while one is signed in → /admin/... is blocked in this tab (see lib/tabRole.js)
  useEffect(() => {
    if (loading) return;
    if (isLoggedIn && getTabRole() !== 'admin') setTabRole('customer');
    if (!isLoggedIn && getTabRole() === 'customer') setTabRole('');
  }, [loading, isLoggedIn]);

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
      <Header />
      <main id="main" className="flex-1">
        {flash && (
          <div className="container-page pt-5">
            <div
              role={err ? 'alert' : 'status'}
              className={`flex items-center gap-3 rounded-xl border px-4 py-3 text-sm ${err ? 'border-danger-line bg-danger-soft text-danger' : 'border-primary-soft-line bg-primary-soft text-fg'}`}
            >
              {err ? <AlertIcon className="h-5 w-5 shrink-0" /> : flash.type === 'info' ? <AlertIcon className="h-5 w-5 shrink-0 text-primary" /> : <CheckBadgeIcon className="h-5 w-5 shrink-0 text-primary" />}
              <span className="flex-1">{flash.message}</span>
              <button onClick={() => setFlash(null)} className="rounded-md p-1 opacity-60 transition-opacity hover:opacity-100" aria-label="Dismiss">
                <CloseIcon className="h-4 w-4" />
              </button>
            </div>
          </div>
        )}
        <Outlet />
      </main>
      {/* "Chat with us" (bottom-right, home page only) is the AI assistant launcher – components/ChatWidget.jsx, mounted in App.jsx */}
      <Footer reserveChatSpace={location.pathname === '/'} />
    </div>
  );
}
