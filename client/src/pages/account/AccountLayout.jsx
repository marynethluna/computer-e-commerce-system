import { NavLink, Outlet, Navigate, useLocation } from 'react-router-dom';
import { useSession } from '../../context/SessionContext';
import { Spinner } from '../../components/PageHeader';
import { GridIcon, OrdersIcon, PinIcon, TagIcon, ChatIcon, UserIcon } from '../../components/Icons';

export const ACCOUNT_TABS = [
  { to: '/account', end: true, label: 'Overview', icon: GridIcon },
  { to: '/account/orders', label: 'My Purchases', icon: OrdersIcon },
  { to: '/account/addresses', label: 'Addresses', icon: PinIcon },
  { to: '/account/coupons', label: 'Coupons', icon: TagIcon },
  { to: '/account/support', label: 'Support', icon: ChatIcon },
  { to: '/account/profile', label: 'Profile', icon: UserIcon },
];

export const initials = (u) => `${u?.first_name?.[0] || ''}${u?.last_name?.[0] || ''}`.toUpperCase() || 'H';

export function Avatar({ user, size = 'h-12 w-12', text = 'text-base' }) {
  return user?.profile_picture ? (
    <img src={user.profile_picture} alt="" className={`${size} shrink-0 rounded-full object-cover ring-2 ring-surface`} />
  ) : (
    <span className={`${size} ${text} flex shrink-0 items-center justify-center rounded-full bg-primary font-semibold text-on-primary`}>{initials(user)}</span>
  );
}

/** Customer dashboard shell: profile card + tab navigation (sidebar on desktop, scrollable tabs on mobile). */
export default function AccountLayout() {
  const { loading, isLoggedIn, user } = useSession();
  const { pathname, search } = useLocation();
  if (loading) return <Spinner label="Loading your account…" />;
  if (!isLoggedIn) return <Navigate to={`/login?next=${encodeURIComponent(pathname + search)}`} replace state={{ flash: { type: 'info', title: 'Log in to continue', message: 'Please log in to view your account.' } }} />;

  const link = ({ isActive }) =>
    `flex shrink-0 items-center gap-2.5 whitespace-nowrap rounded-lg px-3.5 py-2.5 text-sm font-medium transition-colors ${isActive ? 'bg-primary-soft text-primary-ink' : 'text-muted hover:bg-raised hover:text-fg'}`;

  return (
    <div className="container-page py-8">
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-[250px_minmax(0,1fr)]">
        <aside className="min-w-0 lg:sticky lg:top-36 lg:h-fit">
          <div className="card mb-3 flex items-center gap-3 p-4">
            <Avatar user={user} />
            <div className="min-w-0">
              <p className="truncate font-semibold">{user?.first_name} {user?.last_name}</p>
              <p className="truncate text-xs text-muted">{user?.email}</p>
            </div>
          </div>
          <nav aria-label="My account" className="card flex gap-1 overflow-x-auto p-2 lg:flex-col">
            {ACCOUNT_TABS.map((t) => (
              <NavLink key={t.to} to={t.to} end={t.end} className={link}>
                <t.icon className="h-[18px] w-[18px]" /> {t.label}
              </NavLink>
            ))}
          </nav>
        </aside>
        <section className="min-w-0">
          <Outlet />
        </section>
      </div>
    </div>
  );
}

export function TabHeader({ title, text, action }) {
  return (
    <div className="mb-6 flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
      <div>
        <h1 className="text-2xl font-semibold sm:text-3xl">{title}</h1>
        {text && <p className="mt-1 text-sm text-muted">{text}</p>}
      </div>
      {action}
    </div>
  );
}

export function ErrorBox({ message, onRetry }) {
  return (
    <div className="card flex flex-col items-center gap-3 px-6 py-12 text-center">
      <p className="text-sm text-danger">{message}</p>
      {onRetry && <button type="button" onClick={onRetry} className="btn btn-secondary h-10 text-sm">Try again</button>}
    </div>
  );
}
