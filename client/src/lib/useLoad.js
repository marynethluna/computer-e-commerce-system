import { useCallback, useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useLive } from './live';

/**
 * Loads data from an API call; 401 → customer login (or admin login when `admin`).
 * Returns { data, setData, error, loading, reload }.
 *
 * `live`: topic(s) from lib/live.js – when that data changes anywhere (another tab, another user, a background job)
 * the call is repeated quietly: no loading state, and a failed quiet re-load keeps the data already shown.
 */
export function useLoad(fn, deps = [], { admin = false, live = null } = {}) {
  const navigate = useNavigate();
  const [state, setState] = useState({ data: undefined, error: null, loading: true });
  const seq = useRef(0);
  const reload = useCallback(() => {
    const my = ++seq.current;
    setState((s) => ({ ...s, loading: true }));
    return fn()
      .then((data) => my === seq.current && setState({ data, error: null, loading: false }))
      .catch((e) => {
        // admin API answered 403 = this browser is now signed in as a customer → reload so the admin shell shows "Access denied"
        if (admin && e.status === 403 && /store staff only/i.test(e.message || '')) return window.location.reload();
        if (e.status === 401) {
          const back = window.location.pathname + window.location.search;
          navigate(admin ? '/admin/login' : `/login?next=${encodeURIComponent(back)}`, { replace: true, state: { flash: { type: 'info', title: 'Log in to continue', message: 'Please log in first.' } } });
        }
        if (my === seq.current) setState((s) => ({ ...s, error: e.message, loading: false }));
      });
  }, deps); // eslint-disable-line react-hooks/exhaustive-deps
  const quiet = useCallback(() => {
    const my = ++seq.current;
    return fn()
      .then((data) => my === seq.current && setState({ data, error: null, loading: false }))
      .catch(() => {
        /* keep what is shown; the next change or a manual reload tries again */
      });
  }, deps); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    reload();
  }, [reload]);
  useLive(live, quiet);
  const setData = useCallback((upd) => setState((s) => ({ ...s, data: typeof upd === 'function' ? upd(s.data) : upd })), []);
  return { ...state, setData, reload };
}
