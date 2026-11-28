import { useState } from 'react';
import { Link, NavLink, useNavigate } from 'react-router-dom';
import Logo from './Logo';
import { CartIcon, MenuIcon, CloseIcon, SearchIcon } from './Icons';
import { useSession } from '../context/SessionContext';
import { api } from '../lib/api';
import { site } from '../config/site';

const NAV = [
  { to: '/', label: 'Home', end: true },
  { to: '/products', label: 'Shop' },
  { to: '/category/gpu', label: 'GPUs' },
  { to: '/category/cpu', label: 'CPUs' },
  { to: '/faq', label: 'FAQ' },
  { to: '/contact', label: 'Contact' },
  { to: '/about', label: 'About' },
];

/** Port of Project A's header (layouts/app.blade.php): sticky white bar, logo, nav, cart badge, auth buttons. */
export default function Header() {
  const { isLoggedIn, user, cartCount, refresh } = useSession();
  const [open, setOpen] = useState(false);
  const [q, setQ] = useState('');
  const navigate = useNavigate();

  const logout = async () => {
    await api.get('/auth/logout');
    await refresh();
    navigate('/');
  };

  const onSearch = (e) => {
    e.preventDefault();
    navigate(q.trim() ? `/products?search=${encodeURIComponent(q.trim())}` : '/products');
    setOpen(false);
  };

  const navCls = ({ isActive }) => `transition-colors hover:text-brand ${isActive ? 'text-brand' : ''}`;

  return (
    <header className="sticky top-0 z-50 border-b border-line bg-white shadow-sm">
      <div className="mx-auto flex h-[86px] max-w-7xl items-center gap-4 px-6 lg:px-8">
        <Logo />
        <span className="hidden h-5 border-l border-line xl:block" />
        <span className="hidden shrink-0 text-sm font-semibold text-muted xl:block">{site.tagline}</span>

        <nav className="ml-auto mr-2 hidden items-center gap-6 text-[15px] font-semibold text-ink lg:flex">
          {NAV.map((n) => (
            <NavLink key={n.to} to={n.to} end={n.end} className={navCls}>
              {n.label}
            </NavLink>
          ))}
        </nav>

        <div className="ml-auto flex items-center gap-2 lg:ml-0">
          <Link to="/cart" className="relative rounded-xl p-2 transition-colors hover:bg-mint" title="Shopping Cart" aria-label={`Cart (${cartCount})`}>
            <CartIcon className="h-6 w-6" />
            {cartCount > 0 && (
              <span className="absolute -top-1 -right-1 flex h-5 w-5 items-center justify-center rounded-full bg-brand text-[10px] font-bold text-white">{cartCount}</span>
            )}
          </Link>

          {isLoggedIn ? (
            <>
              <Link to="/orders" className="hidden items-center gap-2 rounded-2xl border border-line px-5 py-2.5 text-sm font-bold text-ink transition-colors hover:bg-mint sm:inline-flex">
                {user?.first_name}
              </Link>
              <button onClick={logout} className="hidden rounded-2xl bg-brand px-5 py-2.5 text-sm font-bold text-white transition-opacity hover:opacity-90 sm:inline-block">
                Logout
              </button>
            </>
          ) : (
            <>
              <Link to="/login" className="hidden rounded-2xl border border-line px-5 py-2.5 text-sm font-bold text-ink transition-colors hover:bg-mint sm:inline-block">
                Login
              </Link>
              <Link to="/register" className="hidden rounded-2xl bg-brand px-5 py-2.5 text-sm font-bold text-white transition-opacity hover:opacity-90 sm:inline-block">
                Register
              </Link>
            </>
          )}

          <button className="rounded-xl p-2 hover:bg-mint lg:hidden" onClick={() => setOpen((o) => !o)} aria-label="Menu" aria-expanded={open}>
            {open ? <CloseIcon className="h-6 w-6" /> : <MenuIcon className="h-6 w-6" />}
          </button>
        </div>
      </div>

      {/* Mobile drawer */}
      {open && (
        <div className="border-t border-line bg-white px-6 pb-5 pt-3 lg:hidden">
          <form onSubmit={onSearch} className="relative mb-3">
            <SearchIcon className="absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-faint" />
            <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search products..." className="w-full rounded-xl border border-line bg-white py-2.5 pl-10 pr-4 text-sm focus:outline-none focus:ring-2 focus:ring-leaf/40" />
          </form>
          <nav className="grid gap-1 text-[15px] font-semibold">
            {NAV.map((n) => (
              <NavLink key={n.to} to={n.to} end={n.end} onClick={() => setOpen(false)} className={({ isActive }) => `rounded-xl px-3 py-2 hover:bg-mint ${isActive ? 'bg-mint text-brand' : ''}`}>
                {n.label}
              </NavLink>
            ))}
          </nav>
          <div className="mt-3 grid grid-cols-2 gap-2">
            {isLoggedIn ? (
              <>
                <Link to="/orders" onClick={() => setOpen(false)} className="rounded-2xl border border-line py-2.5 text-center text-sm font-bold">My Orders</Link>
                <button onClick={() => { setOpen(false); logout(); }} className="rounded-2xl bg-brand py-2.5 text-sm font-bold text-white">Logout</button>
              </>
            ) : (
              <>
                <Link to="/login" onClick={() => setOpen(false)} className="rounded-2xl border border-line py-2.5 text-center text-sm font-bold">Login</Link>
                <Link to="/register" onClick={() => setOpen(false)} className="rounded-2xl bg-brand py-2.5 text-center text-sm font-bold text-white">Register</Link>
              </>
            )}
          </div>
        </div>
      )}
    </header>
  );
}
