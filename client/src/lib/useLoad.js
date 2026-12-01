import { useCallback, useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';

/**
 * Loads data from an API call; 401 → customer login (or admin login when `admin`).
 * Returns { data, setData, error, loading, reload }.
 */
export function useLoad(fn, deps = [], { admin = false } = {}) {
  const navigate = useNavigate();
  const [state, setState] = useState({ data: undefined, error: null, loading: true });
  const reload = useCallback(() => {
    setState((s) => ({ ...s, loading: true }));
    return fn()
      .then((data) => setState({ data, error: null, loading: false }))
      .catch((e) => {
        // admin API answered 403 = this browser is now signed in as a customer → reload so the admin shell shows "Access denied"
        if (admin && e.status === 403 && /store staff only/i.test(e.message || '')) return window.location.reload();
        if (e.status === 401) {
          const back = window.location.pathname + window.location.search;
          navigate(admin ? '/admin/login' : `/login?next=${encodeURIComponent(back)}`, { replace: true, state: { flash: { type: 'info', title: 'Log in to continue', message: 'Please log in first.' } } });
        }
        setState((s) => ({ ...s, error: e.message, loading: false }));
      });
  }, deps); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    reload();
  }, [reload]);
  const setData = useCallback((upd) => setState((s) => ({ ...s, data: typeof upd === 'function' ? upd(s.data) : upd })), []);
  return { ...state, setData, reload };
}
