import { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { AdminAPI } from '../lib/api';
import { getTabRole, setTabRole } from '../lib/tabRole';
import { useLive } from '../lib/live';
import { onSidChange } from '../lib/tabSession';

const AdminContext = createContext(null);

/** Admin session (separate from the customer session: req.session.admin_id). */
export function AdminProvider({ children }) {
  const [state, setState] = useState({ loading: true, admin: null, customer: false });
  const [unread, setUnread] = useState(0);

  const refresh = useCallback(async () => {
    try {
      const d = await AdminAPI.me();
      // customer = this TAB is being used as a signed-in customer → no admin panel here (lib/tabRole.js)
      const customerTab = getTabRole() === 'customer' && Boolean(d.customer);
      if (getTabRole() === 'customer' && !d.customer) setTabRole(''); // that customer has logged out meanwhile
      if (!customerTab && d.isAdmin) setTabRole('admin');
      setState({ loading: false, admin: d.isAdmin ? d.admin : null, customer: customerTab });
    } catch {
      setState({ loading: false, admin: null, customer: false });
    }
  }, []);

  const refreshUnread = useCallback(() => {
    AdminAPI.notifications({ filter: 'unread', limit: 1 }).then((d) => setUnread(d.unread)).catch(() => {});
  }, []);

  useEffect(() => {
    refresh();
  }, [refresh]);

  // Live: new orders / returns / chats / reviews create admin notifications → bell updates at once (30 s poll = fallback)
  useLive(state.admin ? ['notifications', 'live_chat_messages'] : null, refreshUnread, { delay: 100 });
  // Per-tab logins: re-check who this tab is when its session changes (login / logout / expiry)
  useEffect(() => onSidChange(() => refresh()), [refresh]);

  // Poll the notification bell every 30 s while logged in
  useEffect(() => {
    if (!state.admin) return undefined;
    refreshUnread();
    const t = setInterval(refreshUnread, 30000);
    return () => clearInterval(t);
  }, [state.admin, refreshUnread]);

  const setAdmin = (admin) => {
    setTabRole(admin ? 'admin' : getTabRole() === 'admin' ? '' : getTabRole()); // login → admin tab · logout → neutral
    setState((s) => ({ ...s, admin }));
  };
  return <AdminContext.Provider value={{ ...state, refresh, setAdmin, unread, refreshUnread }}>{children}</AdminContext.Provider>;
}

export const useAdmin = () => useContext(AdminContext);
