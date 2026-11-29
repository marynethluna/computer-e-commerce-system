import { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { AdminAPI } from '../lib/api';

const AdminContext = createContext(null);

/** Admin session (separate from the customer session: req.session.admin_id). */
export function AdminProvider({ children }) {
  const [state, setState] = useState({ loading: true, admin: null });
  const [unread, setUnread] = useState(0);

  const refresh = useCallback(async () => {
    try {
      const d = await AdminAPI.me();
      setState({ loading: false, admin: d.isAdmin ? d.admin : null });
    } catch {
      setState({ loading: false, admin: null });
    }
  }, []);

  const refreshUnread = useCallback(() => {
    AdminAPI.notifications({ filter: 'unread', limit: 1 }).then((d) => setUnread(d.unread)).catch(() => {});
  }, []);

  useEffect(() => {
    refresh();
  }, [refresh]);

  // Poll the notification bell every 30 s while logged in
  useEffect(() => {
    if (!state.admin) return undefined;
    refreshUnread();
    const t = setInterval(refreshUnread, 30000);
    return () => clearInterval(t);
  }, [state.admin, refreshUnread]);

  const setAdmin = (admin) => setState((s) => ({ ...s, admin }));
  return <AdminContext.Provider value={{ ...state, refresh, setAdmin, unread, refreshUnread }}>{children}</AdminContext.Provider>;
}

export const useAdmin = () => useContext(AdminContext);
