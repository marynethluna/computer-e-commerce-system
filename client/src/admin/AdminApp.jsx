import { Component, useEffect, useRef, useState } from 'react';
import { Routes, Route, Navigate, NavLink, Link, Outlet, useLocation, useNavigate } from 'react-router-dom';
import { AdminProvider, useAdmin } from './AdminContext';
import { AdminAPI } from '../lib/api';
import { useToast } from '../context/ToastContext';
import Logo from '../components/Logo';
import ThemeToggle from '../components/ThemeToggle';
import { PasswordInput } from '../components/form/Fields';
import { Modal, Loading } from './ui';
import {
  GridIcon, ChartIcon, BoxIcon, OrdersIcon, UsersIcon, TagIcon, WrenchIcon, ReturnIcon, ChatIcon, StarIcon, MailIcon,
  QuestionIcon, BellIcon, MenuIcon, CloseIcon, LogoutIcon, UserIcon, ChevronDown, ExternalIcon, AlertIcon,
} from '../components/Icons';
import Dashboard from './pages/Dashboard';
import Products from './pages/Products';
import Orders from './pages/Orders';
import Analytics from './pages/Analytics';
import Customers from './pages/Customers';
import Promotions from './pages/Promotions';
import { Reviews, Notifications, Tickets, Returns, LiveChat, Feedback, Faqs } from './pages/Service';
import Profile from './pages/Profile';

export const NAV = [
  ['Overview', [['/admin/dashboard', 'Dashboard', GridIcon], ['/admin/analytics', 'Sales Analytics', ChartIcon]]],
  ['Store', [['/admin/products', 'Products', BoxIcon], ['/admin/orders', 'Orders', OrdersIcon], ['/admin/customers', 'Customers', UsersIcon], ['/admin/promotions', 'Promo Codes', TagIcon]]],
  ['Customer service', [['/admin/tickets', 'Support Tickets', WrenchIcon], ['/admin/returns', 'Returns & Refunds', ReturnIcon], ['/admin/live-chat', 'Live Chat', ChatIcon], ['/admin/reviews', 'Reviews', StarIcon], ['/admin/feedback', 'Feedback', MailIcon], ['/admin/faqs', 'FAQs', QuestionIcon], ['/admin/notifications', 'Notifications', BellIcon]]],
];

/** /admin/* – separate SPA shell for the HEXORA TECH admin panel. */
export default function AdminApp() {
  useEffect(() => {
    const prev = document.title;
    document.title = 'Admin · HEXORA TECH';
    return () => { document.title = prev; };
  }, []);
  return (
    <AdminProvider>
      <Routes>
        <Route path="login" element={<AdminLogin />} />
        <Route element={<RequireAdmin />}>
          <Route index element={<Navigate to="dashboard" replace />} />
          <Route path="dashboard" element={<Dashboard />} />
          <Route path="analytics" element={<Analytics />} />
          <Route path="products" element={<Products />} />
          <Route path="orders" element={<Orders />} />
          <Route path="customers" element={<Customers />} />
          <Route path="promotions" element={<Promotions />} />
          <Route path="tickets" element={<Tickets />} />
          <Route path="tickets/:id" element={<Tickets />} />
          <Route path="returns" element={<Returns />} />
          <Route path="live-chat" element={<LiveChat />} />
          <Route path="reviews" element={<Reviews />} />
          <Route path="feedback" element={<Feedback />} />
          <Route path="faqs" element={<Faqs />} />
          <Route path="notifications" element={<Notifications />} />
          <Route path="profile" element={<Profile />} />
          <Route path="*" element={<Navigate to="dashboard" replace />} />
        </Route>
      </Routes>
    </AdminProvider>
  );
}

/** Keeps one broken page from blanking the whole admin panel. */
class PageBoundary extends Component {
  constructor(props) {
    super(props);
    this.state = { error: null };
  }
  static getDerivedStateFromError(error) {
    return { error };
  }
  componentDidUpdate(prev) {
    if (prev.resetKey !== this.props.resetKey && this.state.error) this.setState({ error: null });
  }
  render() {
    if (!this.state.error) return this.props.children;
    return (
      <div className="card mx-auto max-w-lg p-8 text-center">
        <AlertIcon className="mx-auto h-8 w-8 text-danger" />
        <p className="mt-3 font-semibold">This page ran into a problem.</p>
        <p className="mt-1 break-words font-mono text-xs text-muted">{String(this.state.error?.message || this.state.error)}</p>
        <button type="button" onClick={() => window.location.reload()} className="btn btn-primary mt-5 h-10 px-4 text-sm">Reload page</button>
      </div>
    );
  }
}

export function AdminAvatar({ admin, size = 'h-9 w-9' }) {
  const ini = `${admin?.first_name?.[0] || 'A'}${admin?.last_name?.[0] || ''}`.toUpperCase();
  return admin?.profile_picture ? (
    <img src={admin.profile_picture} alt="" className={`${size} shrink-0 rounded-full object-cover`} />
  ) : (
    <span className={`${size} flex shrink-0 items-center justify-center rounded-full bg-primary text-sm font-semibold text-on-primary`}>{ini}</span>
  );
}

function RequireAdmin() {
  const { loading, admin } = useAdmin();
  const { pathname } = useLocation();
  if (loading) return <div className="min-h-screen bg-canvas"><Loading label="Checking admin session…" /></div>;
  if (!admin) return <Navigate to="/admin/login" replace state={{ from: pathname }} />;
  return <AdminShell />;
}

function AdminShell() {
  const { admin, unread, setAdmin } = useAdmin();
  const { showToast } = useToast();
  const navigate = useNavigate();
  const { pathname } = useLocation();
  const [drawer, setDrawer] = useState(false);
  const [menu, setMenu] = useState(false);
  const [confirmLogout, setConfirmLogout] = useState(false);
  const [busy, setBusy] = useState(false);
  const menuRef = useRef(null);

  useEffect(() => {
    setDrawer(false);
  }, [pathname]);
  useEffect(() => {
    if (!menu) return undefined;
    const close = (e) => !menuRef.current?.contains(e.target) && setMenu(false);
    document.addEventListener('mousedown', close);
    return () => document.removeEventListener('mousedown', close);
  }, [menu]);

  const logout = async () => {
    setBusy(true);
    try {
      await AdminAPI.logout();
      setAdmin(null);
      navigate('/admin/login', { replace: true, state: { flash: 'You have been logged out.' } });
    } catch (e) {
      showToast(e.message, false);
    } finally {
      setBusy(false);
      setConfirmLogout(false);
    }
  };

  const current = NAV.flatMap(([, items]) => items).find(([to]) => pathname.startsWith(to));

  const sidebar = (
    <nav aria-label="Admin" className="flex h-full flex-col bg-midnight text-silver dark:bg-[#0b1218]">
      <div className="flex h-16 items-center justify-between border-b border-white/10 px-5">
        <Link to="/admin/dashboard" className="flex items-center gap-2.5">
          <Logo tone="dark" className="h-8" linked={false} />
          <span className="rounded bg-electric/15 px-1.5 py-0.5 text-[10px] font-bold uppercase tracking-wider text-electric">Admin</span>
        </Link>
        <button type="button" onClick={() => setDrawer(false)} className="rounded-lg p-1.5 hover:bg-white/10 lg:hidden" aria-label="Close menu"><CloseIcon className="h-5 w-5" /></button>
      </div>
      <div className="flex-1 space-y-6 overflow-y-auto px-3 py-5">
        {NAV.map(([group, items]) => (
          <div key={group}>
            <p className="mb-2 px-3 text-[10px] font-semibold uppercase tracking-[0.16em] text-silver/50">{group}</p>
            <ul className="space-y-0.5">
              {items.map(([to, label, Icon]) => (
                <li key={to}>
                  <NavLink to={to} className={({ isActive }) => `flex items-center gap-3 rounded-lg px-3 py-2 text-sm font-medium transition-colors ${isActive ? 'bg-electric/15 text-white' : 'text-silver/80 hover:bg-white/5 hover:text-white'}`}>
                    {({ isActive }) => (
                      <>
                        <Icon className={`h-[18px] w-[18px] ${isActive ? 'text-electric' : ''}`} />
                        <span className="flex-1">{label}</span>
                        {to === '/admin/notifications' && unread > 0 && <span className="rounded-full bg-electric px-1.5 text-[10px] font-bold text-midnight">{unread > 99 ? '99+' : unread}</span>}
                      </>
                    )}
                  </NavLink>
                </li>
              ))}
            </ul>
          </div>
        ))}
      </div>
      <a href="/" target="_blank" rel="noreferrer" className="m-3 flex items-center gap-2 rounded-lg border border-white/10 px-3 py-2 text-xs font-medium text-silver/80 hover:bg-white/5 hover:text-white">
        <ExternalIcon className="h-4 w-4" /> View storefront
      </a>
    </nav>
  );

  return (
    <div className="min-h-screen bg-canvas text-fg">
      <aside className="fixed inset-y-0 left-0 z-40 hidden w-64 lg:block">{sidebar}</aside>
      {drawer && (
        <div className="fixed inset-0 z-50 lg:hidden" role="dialog" aria-modal="true">
          <div className="absolute inset-0 bg-overlay" onClick={() => setDrawer(false)} />
          <aside className="absolute inset-y-0 left-0 w-72 max-w-[85%]">{sidebar}</aside>
        </div>
      )}
      <div className="lg:pl-64">
        <header className="sticky top-0 z-30 flex h-16 items-center gap-3 border-b border-line bg-canvas/95 px-4 backdrop-blur sm:px-6">
          <button type="button" onClick={() => setDrawer(true)} className="rounded-lg p-2 text-muted hover:bg-raised lg:hidden" aria-label="Open menu"><MenuIcon className="h-5 w-5" /></button>
          <p className="min-w-0 flex-1 truncate text-sm font-medium text-muted">{current ? current[1] : pathname.startsWith('/admin/profile') ? 'My profile' : 'Admin'}</p>
          <ThemeToggle />
          <Link to="/admin/notifications" className="relative rounded-full p-2 text-muted hover:bg-raised hover:text-fg" aria-label={`Notifications${unread ? ` (${unread} unread)` : ''}`}>
            <BellIcon className="h-5 w-5" />
            {unread > 0 && <span className="absolute right-1 top-1 flex h-4 min-w-4 items-center justify-center rounded-full bg-danger px-1 text-[10px] font-bold text-white">{unread > 9 ? '9+' : unread}</span>}
          </Link>
          <div ref={menuRef} className="relative">
            <button type="button" onClick={() => setMenu((m) => !m)} aria-haspopup="menu" aria-expanded={menu} className="flex items-center gap-2 rounded-full py-1 pl-1 pr-2 hover:bg-raised">
              <AdminAvatar admin={admin} size="h-8 w-8" />
              <span className="hidden max-w-[140px] truncate text-sm font-medium sm:block">{admin.first_name}</span>
              <ChevronDown className={`h-3.5 w-3.5 text-muted transition-transform ${menu ? 'rotate-180' : ''}`} />
            </button>
            {menu && (
              <div role="menu" className="absolute right-0 top-[calc(100%+8px)] w-60 rounded-xl border border-line bg-surface p-1.5 shadow-float">
                <div className="border-b border-line-soft px-3 pb-2.5 pt-2">
                  <p className="truncate text-sm font-semibold">{admin.first_name} {admin.last_name}</p>
                  <p className="truncate text-xs text-muted">{admin.email}</p>
                </div>
                <Link role="menuitem" to="/admin/profile" onClick={() => setMenu(false)} className="mt-1.5 flex items-center gap-2.5 rounded-lg px-3 py-2 text-sm font-medium hover:bg-raised"><UserIcon className="h-4 w-4 text-muted" /> My profile</Link>
                <button role="menuitem" type="button" onClick={() => { setMenu(false); setConfirmLogout(true); }} className="flex w-full items-center gap-2.5 rounded-lg px-3 py-2 text-left text-sm font-medium text-danger hover:bg-danger-soft"><LogoutIcon className="h-4 w-4" /> Log out</button>
              </div>
            )}
          </div>
        </header>
        <main className="mx-auto max-w-[1400px] px-4 py-6 sm:px-6 lg:py-8">
          <PageBoundary resetKey={pathname}>
            <Outlet />
          </PageBoundary>
        </main>
      </div>

      <Modal
        open={confirmLogout}
        onClose={() => setConfirmLogout(false)}
        title="Log out of the admin panel?"
        size="max-w-sm"
        footer={
          <>
            <button type="button" onClick={() => setConfirmLogout(false)} className="btn btn-secondary h-10 px-4 text-sm">Stay logged in</button>
            <button type="button" onClick={logout} disabled={busy} className="btn h-10 bg-danger px-4 text-sm text-white hover:opacity-90 dark:text-midnight">{busy ? 'Logging out…' : 'Log out'}</button>
          </>
        }
      >
        <p className="text-sm text-muted">You'll need to sign in again to manage orders, products and support requests. Your customer storefront session isn't affected.</p>
      </Modal>
    </div>
  );
}

function AdminLogin() {
  const { admin, loading, setAdmin } = useAdmin();
  const navigate = useNavigate();
  const { state } = useLocation();
  const [form, setForm] = useState({ email: '', password: '' });
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  if (loading) return <div className="min-h-screen bg-canvas"><Loading /></div>;
  if (admin) return <Navigate to={state?.from || '/admin/dashboard'} replace />;

  const submit = async (e) => {
    e.preventDefault();
    if (!form.email.trim() || !form.password) return setError('Please enter your email and password.');
    setBusy(true);
    setError('');
    try {
      const d = await AdminAPI.login(form.email.trim(), form.password);
      setAdmin(d.admin);
      navigate(state?.from || '/admin/dashboard', { replace: true });
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="grid min-h-screen bg-canvas lg:grid-cols-2">
      <div className="relative hidden overflow-hidden bg-[#0b1218] lg:block">
        <img src="/images/products/hero-gaming.jpg" alt="" className="absolute inset-0 h-full w-full object-cover object-[78%_center] opacity-70" />
        <div className="absolute inset-0 bg-linear-to-t from-[#0b1218] via-[#0b1218]/40 to-[#0b1218]/30" />
        <div className="relative flex h-full flex-col justify-between p-12 text-white">
          <Logo tone="dark" className="h-10" linked={false} />
          <div>
            <p className="flex items-center gap-3 font-display text-xs font-semibold uppercase tracking-[0.2em] text-electric"><span className="h-px w-8 bg-electric" />Admin console</p>
            <h1 className="mt-4 max-w-md font-display text-4xl font-semibold leading-tight text-white">Run the store that powers every setup.</h1>
            <p className="mt-3 max-w-md text-silver">Orders, inventory, promos, analytics and customer support, all in one place.</p>
          </div>
        </div>
      </div>
      <div className="flex items-center justify-center px-5 py-12">
        <div className="w-full max-w-sm">
          <div className="mb-8 flex items-center justify-between">
            <Logo className="h-9" linked={false} />
            <ThemeToggle />
          </div>
          <h2 className="text-2xl font-semibold">Admin sign in</h2>
          <p className="mt-1 text-sm text-muted">Authorized HEXORA TECH staff only.</p>
          {state?.flash && !error && <p role="status" className="mt-5 rounded-lg border border-primary-soft-line bg-primary-soft px-3 py-2 text-sm">{state.flash}</p>}
          {error && <p role="alert" className="mt-5 flex items-center gap-2 rounded-lg border border-danger-line bg-danger-soft px-3 py-2 text-sm text-danger"><AlertIcon className="h-4 w-4 shrink-0" />{error}</p>}
          <form onSubmit={submit} noValidate className="mt-6 space-y-4">
            <div>
              <label htmlFor="ad-email" className="mb-1.5 block text-sm font-medium">Email</label>
              <input id="ad-email" type="email" autoComplete="username" className="field h-11" placeholder="admin@hexoratech.ph" value={form.email} onChange={(e) => setForm((f) => ({ ...f, email: e.target.value }))} />
            </div>
            <div>
              <label htmlFor="ad-pass" className="mb-1.5 block text-sm font-medium">Password</label>
              <PasswordInput id="ad-pass" autoComplete="current-password" placeholder="Enter your password" value={form.password} onChange={(e) => setForm((f) => ({ ...f, password: e.target.value }))} />
            </div>
            <button disabled={busy} className="btn btn-primary h-11 w-full">{busy ? 'Signing in…' : 'Sign in'}</button>
          </form>
          <Link to="/" className="mt-6 block text-center text-sm text-muted hover:text-fg">← Back to store</Link>
        </div>
      </div>
    </div>
  );
}
