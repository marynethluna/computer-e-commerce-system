import { useCallback, useEffect, useRef, useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { NotificationsAPI } from '../lib/api';
import { BellIcon, OrdersIcon, CreditCardIcon, TruckIcon, ReturnIcon, CheckIcon } from './Icons';
import { useLive } from '../lib/live';

const ICON = { order: OrdersIcon, payment: CreditCardIcon, shipping: TruckIcon, refund: CreditCardIcon, return: ReturnIcon };
const ago = (d) => {
  const s = Math.max(0, (Date.now() - new Date(d)) / 1000);
  if (s < 60) return 'just now';
  if (s < 3600) return `${Math.floor(s / 60)}m ago`;
  if (s < 86400) return `${Math.floor(s / 3600)}h ago`;
  if (s < 604800) return `${Math.floor(s / 86400)}d ago`;
  return new Date(d).toLocaleDateString('en-PH', { month: 'short', day: 'numeric' });
};

/** Customer order/return notifications in the store header (polls every 60 s + on route change). */
export default function NotificationBell() {
  const [open, setOpen] = useState(false);
  const [data, setData] = useState({ unread: 0, notifications: [] });
  const ref = useRef(null);
  const { pathname } = useLocation();

  const load = useCallback(() => {
    NotificationsAPI.list(15).then(setData).catch(() => {});
  }, []);
  useEffect(() => {
    load();
    const t = setInterval(() => {
      if (document.visibilityState === 'visible') load();
    }, 60000);
    return () => clearInterval(t);
  }, [load]);
  useEffect(() => {
    setOpen(false);
    load();
  }, [pathname, load]);
  useLive('notifications', load, { delay: 100 }); // instant: order shipped, refund done, reply from the store…
  useEffect(() => {
    if (!open) return undefined;
    const onDown = (e) => {
      if (!ref.current?.contains(e.target)) setOpen(false);
    };
    const onKey = (e) => {
      if (e.key === 'Escape') setOpen(false);
    };
    document.addEventListener('mousedown', onDown);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('mousedown', onDown);
      document.removeEventListener('keydown', onKey);
    };
  }, [open]);

  const markOne = (n) => {
    if (n.is_read) return;
    setData((d) => ({ unread: Math.max(0, d.unread - 1), notifications: d.notifications.map((x) => (x.id === n.id ? { ...x, is_read: true } : x)) }));
    NotificationsAPI.read(n.id).catch(() => {});
  };
  const markAll = () => {
    setData((d) => ({ unread: 0, notifications: d.notifications.map((x) => ({ ...x, is_read: true })) }));
    NotificationsAPI.readAll().catch(() => {});
  };

  return (
    <div ref={ref} className="relative">
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        aria-haspopup="true"
        aria-expanded={open}
        aria-label={`Notifications${data.unread ? `, ${data.unread} unread` : ''}`}
        title="Notifications"
        className={`relative flex h-10 w-10 items-center justify-center rounded-full transition-colors hover:bg-raised hover:text-fg ${open ? 'bg-raised text-fg' : 'text-muted'}`}
      >
        <BellIcon className="h-[21px] w-[21px]" />
        {data.unread > 0 && (
          <span className="absolute right-0.5 top-0.5 flex h-[18px] min-w-[18px] items-center justify-center rounded-full bg-accent px-1 text-[10px] font-semibold text-on-accent ring-2 ring-canvas">
            {data.unread > 9 ? '9+' : data.unread}
          </span>
        )}
      </button>
      {open && (
        <div className="absolute right-0 top-12 z-50 w-[min(92vw,360px)] overflow-hidden rounded-2xl border border-line bg-surface shadow-float" role="dialog" aria-label="Notifications">
          <div className="flex items-center justify-between border-b border-line px-4 py-3">
            <p className="text-sm font-semibold text-fg">Notifications</p>
            {data.unread > 0 && (
              <button type="button" onClick={markAll} className="flex items-center gap-1 text-xs font-medium text-accent-ink hover:underline">
                <CheckIcon className="h-3.5 w-3.5" /> Mark all as read
              </button>
            )}
          </div>
          {data.notifications.length === 0 ? (
            <p className="px-4 py-10 text-center text-sm text-muted">No notifications yet. Order updates will appear here.</p>
          ) : (
            <ul className="max-h-[420px] divide-y divide-line overflow-y-auto">
              {data.notifications.map((n) => {
                const Icon = ICON[n.type] || BellIcon;
                const body = (
                  <>
                    <span className={`mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-full ${n.is_read ? 'bg-raised text-muted' : 'bg-accent-soft text-accent-ink'}`}><Icon className="h-4 w-4" /></span>
                    <span className="min-w-0 flex-1">
                      <span className={`block text-sm ${n.is_read ? 'text-muted' : 'font-semibold text-fg'}`}>{n.title}</span>
                      {n.message && <span className="mt-0.5 line-clamp-2 block text-xs text-muted">{n.message}</span>}
                      <span className="mt-1 block text-[11px] text-faint">{ago(n.created_at)}</span>
                    </span>
                    {!n.is_read && <span className="mt-2 h-2 w-2 shrink-0 rounded-full bg-accent" aria-label="Unread" />}
                  </>
                );
                const cls = 'flex w-full gap-3 px-4 py-3 text-left transition-colors hover:bg-raised';
                return (
                  <li key={n.id}>
                    {n.related_link ? (
                      <Link to={n.related_link} onClick={() => markOne(n)} className={cls}>{body}</Link>
                    ) : (
                      <button type="button" onClick={() => markOne(n)} className={cls}>{body}</button>
                    )}
                  </li>
                );
              })}
            </ul>
          )}
          <Link to="/account/orders" className="block border-t border-line px-4 py-2.5 text-center text-xs font-medium text-muted hover:bg-raised hover:text-fg">Go to My Purchases</Link>
        </div>
      )}
    </div>
  );
}
