import { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { api, CartAPI } from '../lib/api';
import { useToast } from './ToastContext';
import { getTabRole, setTabRole } from '../lib/tabRole';

/**
 * Mirrors what Project A's Blade layout reads from the Laravel session on every request:
 * session('user_id'), session('first_name') and count(unique ids in session('cart')) for the cart badge.
 */
const SessionContext = createContext(null);

export function SessionProvider({ children }) {
  const { showToast } = useToast();
  const [state, setState] = useState({ loading: true, isLoggedIn: false, user: null, cartCount: 0, recentSearches: [] });

  const refresh = useCallback(async () => {
    try {
      const s = await api.get('/session');
      if (getTabRole() === 'admin' && !s.isAdmin) setTabRole(''); // the admin has logged out meanwhile → normal store tab again
      setState({ loading: false, ...s });
    } catch {
      setState((p) => ({ ...p, loading: false }));
    }
  }, []);

  useEffect(() => {
    refresh();
  }, [refresh]);

  const setCartCount = useCallback((n) => setState((p) => ({ ...p, cartCount: n })), []);

  /** Project A addToCart(id, qty, btn) → POST /cart-ajax {action:'add'} + Project B success toast */
  const addToCart = useCallback(
    async (id, qty = 1) => {
      try {
        const d = await CartAPI.ajax('add', { id, qty });
        if (d.success) {
          setCartCount(d.count);
          showToast('Product successfully added to cart!', true, 'Added to Cart');
        } else {
          showToast(d.message || 'Product is out of stock', false, /stock/i.test(d.message) ? 'Out of Stock' : 'Unavailable');
        }
        return d;
      } catch (e) {
        showToast(e.status === 403 ? e.message : 'Network error', false, e.status === 403 ? 'Access denied' : undefined);
        return { success: false, message: e.message || 'Network error' };
      }
    },
    [setCartCount, showToast]
  );

  // adminTab = this tab is being used as the admin → the store is view-only here: no customer account, cart, checkout or login
  const adminTab = !state.loading && Boolean(state.isAdmin) && getTabRole() === 'admin';
  return <SessionContext.Provider value={{ ...state, adminTab, refresh, setCartCount, addToCart }}>{children}</SessionContext.Provider>;
}

export const useSession = () => useContext(SessionContext);
