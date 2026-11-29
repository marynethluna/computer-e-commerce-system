import { useEffect, useRef, useState } from 'react';
import { Link, NavLink, useLocation, useNavigate, useSearchParams } from 'react-router-dom';
import Logo from './Logo';
import ThemeToggle from './ThemeToggle';
import { CartIcon, MenuIcon, CloseIcon, SearchIcon, UserIcon, ChevronDown, OrdersIcon, LogoutIcon, CategoryIcon, GridIcon } from './Icons';
import { useSession } from '../context/SessionContext';
import { useConfirm } from '../context/ConfirmContext';
import { api } from '../lib/api';
import { CATEGORIES } from '../config/site';

const PAGES = [
  { to: '/faq', label: 'FAQ' },
  { to: '/contact', label: 'Contact' },
  { to: '/about', label: 'About' },
];

/** Shared click-outside / Escape handling for header dropdowns. */
function useDismiss(open, setOpen, ref) {
  const { pathname, search } = useLocation();
  useEffect(() => {
    setOpen(false);
  }, [pathname, search, setOpen]);
  useEffect(() => {
    if (!open) return;
    const onDown = (e) => !ref.current?.contains(e.target) && setOpen(false);
    const onKey = (e) => e.key === 'Escape' && setOpen(false);
    document.addEventListener('mousedown', onDown);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('mousedown', onDown);
      document.removeEventListener('keydown', onKey);
    };
  }, [open, setOpen, ref]);
}

/** "Shop" nav item (JanShop layout) with a dropdown of every category, so Keyboards/Mice/Headsets etc. stay one click away. */
function ShopMenu({ active, navCls }) {
  const [open, setOpen] = useState(false);
  const ref = useRef(null);
  useDismiss(open, setOpen, ref);
  return (
    <div ref={ref} className="relative" onMouseLeave={() => setOpen(false)}>
      <button type="button" onClick={() => setOpen((o) => !o)} onMouseEnter={() => setOpen(true)} aria-haspopup="menu" aria-expanded={open} className={`${navCls(active)} gap-1`}>
        Shop <ChevronDown className={`h-3.5 w-3.5 transition-transform ${open ? 'rotate-180' : ''}`} />
      </button>
      {open && (
        <div className="absolute left-1/2 top-full z-50 -translate-x-1/2 pt-2">
          <div role="menu" className="w-64 rounded-xl border border-line bg-surface p-1.5 shadow-float">
            <Link role="menuitem" to="/products" className="flex items-center gap-3 rounded-lg px-3 py-2.5 text-sm font-semibold text-fg hover:bg-raised">
              <GridIcon className="h-[18px] w-[18px] text-primary" /> All Products
            </Link>
            <div className="my-1 h-px bg-line-soft" />
            {CATEGORIES.map((c) => (
              <Link key={c.slug} role="menuitem" to={`/category/${c.slug}`} className="flex items-center gap-3 rounded-lg px-3 py-2 text-sm font-medium text-fg hover:bg-raised">
                <CategoryIcon name={c.icon} className="h-[18px] w-[18px] text-muted" /> {c.title}
              </Link>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}

/** Search box shared by the desktop bar and the mobile drawer (GET /products?search=…). */
function SearchForm({ onDone, className = '', autoFocus = false }) {
  const navigate = useNavigate();
  const [params] = useSearchParams();
  const [q, setQ] = useState(params.get('search') || '');
  const submit = (e) => {
    e.preventDefault();
    navigate(q.trim() ? `/products?search=${encodeURIComponent(q.trim())}` : '/products');
    onDone?.();
  };
  return (
    <form onSubmit={submit} role="search" className={`relative ${className}`}>
      <SearchIcon className="pointer-events-none absolute left-3.5 top-1/2 h-[18px] w-[18px] -translate-y-1/2 text-faint" />
      <input
        type="search"
        value={q}
        onChange={(e) => setQ(e.target.value)}
        autoFocus={autoFocus}
        placeholder="Search products or brands…"
        aria-label="Search products"
        className="h-11 w-full rounded-full border border-line bg-subtle pl-11 pr-4 text-sm text-fg placeholder:text-faint transition-colors focus:border-primary focus:bg-surface focus:outline-none focus:ring-3 focus:ring-primary-soft"
      />
    </form>
  );
}

/** Account icon + dropdown (login/register for guests, orders/logout for customers). */
function AccountMenu({ isLoggedIn, user, onLogout }) {
  const [open, setOpen] = useState(false);
  const ref = useRef(null);
  useDismiss(open, setOpen, ref);

  const item = 'flex w-full items-center gap-2.5 rounded-lg px-3 py-2 text-left text-sm font-medium text-fg transition-colors hover:bg-raised';
  return (
    <div ref={ref} className="relative hidden sm:block">
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        aria-haspopup="menu"
        aria-expanded={open}
        aria-label="Account"
        className="flex h-10 items-center gap-1.5 rounded-full px-2.5 text-muted transition-colors hover:bg-raised hover:text-fg"
      >
        {isLoggedIn && user?.profile_picture ? <img src={user.profile_picture} alt="" className="h-7 w-7 rounded-full object-cover ring-1 ring-line" /> : <UserIcon className="h-[21px] w-[21px]" />}
        {isLoggedIn && <span className="hidden max-w-[110px] truncate text-sm font-medium text-fg xl:inline">{user?.first_name}</span>}
        <ChevronDown className={`hidden h-3.5 w-3.5 transition-transform md:block ${open ? 'rotate-180' : ''}`} />
      </button>
      {open && (
        <div role="menu" className="absolute right-0 top-[calc(100%+8px)] z-50 w-60 rounded-xl border border-line bg-surface p-1.5 shadow-float">
          {isLoggedIn ? (
            <>
              <div className="border-b border-line-soft px-3 pb-2.5 pt-2">
                <p className="text-xs text-muted">Signed in as</p>
                <p className="truncate text-sm font-semibold text-fg">{[user?.first_name, user?.last_name].filter(Boolean).join(' ')}</p>
                {user?.email && <p className="truncate text-xs text-muted">{user.email}</p>}
              </div>
              <div className="pt-1.5">
                <Link role="menuitem" to="/account" onClick={() => setOpen(false)} className={item}><GridIcon className="h-4 w-4 text-muted" /> My Account</Link>
                <Link role="menuitem" to="/account/orders" onClick={() => setOpen(false)} className={item}><OrdersIcon className="h-4 w-4 text-muted" /> My Orders</Link>
                <Link role="menuitem" to="/cart" onClick={() => setOpen(false)} className={item}><CartIcon className="h-4 w-4 text-muted" /> My Cart</Link>
                <button role="menuitem" type="button" onClick={() => { setOpen(false); onLogout(); }} className={`${item} text-danger hover:bg-danger-soft`}>
                  <LogoutIcon className="h-4 w-4" /> Log out
                </button>
              </div>
            </>
          ) : (
            <div className="p-2">
              <p className="text-sm font-semibold text-fg">Welcome to HEXORA TECH</p>
              <p className="mt-0.5 text-xs text-muted">Sign in to check out, track orders and claim coupons.</p>
              <div className="mt-3 grid gap-2">
                <Link role="menuitem" to="/login" className="btn btn-primary w-full">Log in</Link>
                <Link role="menuitem" to="/register" className="btn btn-secondary w-full">Create account</Link>
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}

/** Sticky store header (JanShop layout + HEXORA tools): logo · Home/Shop/GPUs/CPUs/FAQ/Contact/About · search · theme · account · cart. */
export default function Header() {
  const { isLoggedIn, user, cartCount, refresh } = useSession();
  const [drawer, setDrawer] = useState(false);
  const [scrolled, setScrolled] = useState(false);
  const [searchOpen, setSearchOpen] = useState(false); // lg–xl: search collapses to an icon
  const navigate = useNavigate();
  const confirm = useConfirm();
  const { pathname, search } = useLocation();

  useEffect(() => { setDrawer(false); setSearchOpen(false); }, [pathname, search]);
  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 4);
    onScroll();
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, []);
  useEffect(() => {
    document.body.style.overflow = drawer ? 'hidden' : '';
    return () => { document.body.style.overflow = ''; };
  }, [drawer]);

  const logout = async () => {
    const ok = await confirm({ title: 'Log out of HEXORA TECH?', message: 'Your cart is saved to your account. You can log back in anytime.', confirmText: 'Log out', danger: true });
    if (!ok) return;
    await api.get('/auth/logout');
    await refresh();
    navigate('/');
  };

  const catActive = (slug) => pathname === `/category/${slug}`;
  const shopActive = pathname === '/products' || (pathname.startsWith('/category/') && !catActive('gpu') && !catActive('cpu')) || pathname.startsWith('/product/');
  const navCls = (active) =>
    `inline-flex h-10 items-center whitespace-nowrap text-[15px] font-medium transition-colors ${active ? 'text-primary-ink' : 'text-fg hover:text-primary-ink'}`;

  return (
    <header className={`sticky top-0 z-50 border-b border-line bg-canvas ${scrolled ? 'shadow-card' : ''}`}>
      <div className="container-page flex h-[72px] items-center gap-3 lg:gap-6 xl:gap-8">
        <button type="button" className="-ml-2 flex h-10 w-10 items-center justify-center rounded-full text-fg hover:bg-raised lg:hidden" onClick={() => setDrawer(true)} aria-label="Open menu" aria-expanded={drawer}>
          <MenuIcon className="h-6 w-6" />
        </button>

        <Logo className="h-8 sm:h-9" />

        {/* Main navigation (JanShop) */}
        <nav aria-label="Main" className="hidden items-center gap-6 lg:flex xl:gap-7">
          <NavLink to="/" end className={({ isActive }) => navCls(isActive)}>Home</NavLink>
          <ShopMenu active={shopActive} navCls={navCls} />
          <NavLink to="/category/gpu" className={() => navCls(catActive('gpu'))}>GPUs</NavLink>
          <NavLink to="/category/cpu" className={() => navCls(catActive('cpu'))}>CPUs</NavLink>
          {PAGES.map((p) => (
            <NavLink key={p.to} to={p.to} className={({ isActive }) => navCls(isActive)}>{p.label}</NavLink>
          ))}
        </nav>

        {/* Search (HEXORA): inline on md–lg and xl+, icon toggle between lg and xl where the nav needs the room */}
        <SearchForm key={search} className="mx-auto hidden w-full max-w-xl md:block lg:hidden xl:ml-auto xl:mr-0 xl:block xl:max-w-sm 2xl:max-w-md" />

        <div className="ml-auto flex items-center gap-0.5 md:ml-0 lg:ml-auto xl:ml-0">
          <button
            type="button"
            onClick={() => setSearchOpen((o) => !o)}
            aria-label="Search"
            aria-expanded={searchOpen}
            className={`hidden h-10 w-10 items-center justify-center rounded-full transition-colors hover:bg-raised hover:text-fg lg:flex xl:hidden ${searchOpen ? 'bg-raised text-fg' : 'text-muted'}`}
          >
            {searchOpen ? <CloseIcon className="h-5 w-5" /> : <SearchIcon className="h-5 w-5" />}
          </button>
          <ThemeToggle />
          <AccountMenu isLoggedIn={isLoggedIn} user={user} onLogout={logout} />
          <Link to="/cart" className="relative flex h-10 w-10 items-center justify-center rounded-full text-muted transition-colors hover:bg-raised hover:text-fg" aria-label={`Shopping cart, ${cartCount} item${cartCount === 1 ? '' : 's'}`} title="Shopping cart">
            <CartIcon className="h-[22px] w-[22px]" />
            {cartCount > 0 && (
              <span className="absolute right-0.5 top-0.5 flex h-[18px] min-w-[18px] items-center justify-center rounded-full bg-primary px-1 text-[10px] font-semibold text-on-primary ring-2 ring-canvas">
                {cartCount > 99 ? '99+' : cartCount}
              </span>
            )}
          </Link>
        </div>
      </div>

      {/* lg–xl search row (opened from the search icon) */}
      {searchOpen && (
        <div className="hidden border-t border-line-soft py-3 lg:block xl:hidden">
          <div className="container-page"><SearchForm key={search} autoFocus /></div>
        </div>
      )}

      {/* Mobile search row */}
      <div className="container-page pb-3 md:hidden">
        <SearchForm key={search} />
      </div>

      {/* Mobile drawer */}
      {drawer && (
        <div className="fixed inset-0 z-[60] lg:hidden" role="dialog" aria-modal="true" aria-label="Menu">
          <button type="button" className="absolute inset-0 bg-overlay" onClick={() => setDrawer(false)} aria-label="Close menu" />
          <div className="absolute inset-y-0 left-0 flex w-[min(86vw,360px)] flex-col overflow-y-auto border-r border-line bg-canvas shadow-float">
            <div className="flex h-[68px] items-center justify-between border-b border-line px-5">
              <Logo className="h-8" />
              <button type="button" onClick={() => setDrawer(false)} className="flex h-10 w-10 items-center justify-center rounded-full hover:bg-raised" aria-label="Close menu">
                <CloseIcon className="h-5 w-5" />
              </button>
            </div>
            <div className="space-y-6 p-5">
              <div>
                <p className="mb-2 px-3 text-xs font-semibold uppercase tracking-[0.12em] text-faint">Shop</p>
                <nav className="grid gap-0.5">
                  <Link to="/products" className={`flex items-center gap-3 rounded-lg px-3 py-2.5 text-sm font-medium ${pathname === '/products' ? 'bg-primary-soft text-primary-ink' : 'text-fg hover:bg-raised'}`}>
                    <GridIcon className="h-5 w-5" /> All Products
                  </Link>
                  {CATEGORIES.map((c) => (
                    <Link key={c.slug} to={`/category/${c.slug}`} className={`flex items-center gap-3 rounded-lg px-3 py-2.5 text-sm font-medium ${catActive(c.slug) ? 'bg-primary-soft text-primary-ink' : 'text-fg hover:bg-raised'}`}>
                      <CategoryIcon name={c.icon} className="h-5 w-5" /> {c.title}
                    </Link>
                  ))}
                </nav>
              </div>
              <div>
                <p className="mb-2 px-3 text-xs font-semibold uppercase tracking-[0.12em] text-faint">Store</p>
                <nav className="grid gap-0.5">
                  {[{ to: '/', label: 'Home' }, ...PAGES].map((p) => (
                    <Link key={p.to} to={p.to} className={`rounded-lg px-3 py-2.5 text-sm font-medium ${pathname === p.to ? 'bg-primary-soft text-primary-ink' : 'text-fg hover:bg-raised'}`}>{p.label}</Link>
                  ))}
                </nav>
              </div>
              <div className="border-t border-line pt-5">
                {isLoggedIn ? (
                  <>
                    <p className="mb-3 px-1 text-sm text-muted">Signed in as <span className="font-semibold text-fg">{user?.first_name}</span></p>
                    <div className="grid grid-cols-2 gap-2">
                      <Link to="/account" className="btn btn-secondary">My Account</Link>
                      <button type="button" onClick={logout} className="btn btn-danger-outline">Log out</button>
                    </div>
                  </>
                ) : (
                  <div className="grid grid-cols-2 gap-2">
                    <Link to="/login" className="btn btn-primary">Log in</Link>
                    <Link to="/register" className="btn btn-secondary">Register</Link>
                  </div>
                )}
              </div>
            </div>
          </div>
        </div>
      )}
    </header>
  );
}
