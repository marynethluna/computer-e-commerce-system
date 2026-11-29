import { countUnique } from '../services/cartService.js';

/** GET /api/session – what the Blade layout reads from session() on every page. */
export const getSession = (req, res) => {
  const s = req.session;
  res.json({
    isLoggedIn: Boolean(s.user_id),
    user: s.user_id ? { id: s.user_id, first_name: s.first_name, last_name: s.last_name, email: s.email, profile_picture: s.profile_picture || '' } : null,
    cartCount: countUnique(s.cart || []),
    recentSearches: s.recent_searches || [],
  });
};
