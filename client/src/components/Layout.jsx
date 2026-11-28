import { useEffect, useState } from 'react';
import { Outlet, useLocation, Link } from 'react-router-dom';
import Header from './Header';
import Footer from './Footer';
import { ChatIcon } from './Icons';
import { site } from '../config/site';

/** Port of Project A layouts/app.blade.php: announcement bar → header → flash banners → page → footer. */
export default function Layout() {
  const location = useLocation();
  const [flash, setFlash] = useState(null);

  // Equivalent of Laravel's session('success') / session('error') flash messages
  useEffect(() => {
    // (login page renders its own alert inside the card, like Project A)
    setFlash(location.pathname === '/login' ? null : location.state?.flash ?? null);
    window.scrollTo(0, 0);
  }, [location.pathname, location.key]); // eslint-disable-line react-hooks/exhaustive-deps

  return (
    <div className="flex min-h-screen flex-col">
      <div className="bg-brand px-4 py-[7px] text-center text-xs font-bold text-white">{site.announcement}</div>
      <Header />
      <main className="flex-1">
        {flash && (
          <div className="mx-auto max-w-7xl px-6 pt-4">
            <div className={`flex items-center justify-between rounded-xl border px-4 py-3 text-sm ${flash.type === 'error' ? 'border-red-200 bg-red-50 text-red-700' : 'border-mint-border bg-mint text-[#1b5e20]'}`}>
              <span>{flash.message}</span>
              <button onClick={() => setFlash(null)} className="ml-4 opacity-60 hover:opacity-100" aria-label="Dismiss">✕</button>
            </div>
          </div>
        )}
        <Outlet />
      </main>
      <Footer />
      {location.pathname === '/' && (
        <Link to="/contact" className="fixed bottom-8 right-8 z-[9998] flex items-center gap-3 rounded-full bg-brand px-5 py-3 text-white shadow-lg transition-all duration-300 hover:scale-105 hover:opacity-90" aria-label="Chat with us">
          <ChatIcon className="h-5 w-5" />
          <span className="hidden text-sm font-semibold md:inline">Chat with us</span>
          <span className="absolute -top-1 -right-1 h-3.5 w-3.5 animate-pulse rounded-full border-2 border-white bg-green-400" />
        </Link>
      )}
    </div>
  );
}
