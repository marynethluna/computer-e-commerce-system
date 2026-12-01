import { countUnique } from '../services/cartService.js';

/** GET /api/session – what the Blade layout reads from session() on every page. */
export const getSession = (req, res) => {
  const s = req.session;
  res.json({
    isLoggedIn: Boolean(s.user_id),
    isAdmin: Boolean(s.admin_id), // lets the store tell an admin tab apart (client/src/lib/tabRole.js)
    user: s.user_id ? { id: s.user_id, first_name: s.first_name, last_name: s.last_name, email: s.email, profile_picture: s.profile_picture || '' } : null,
    cartCount: countUnique(s.cart || []),
    recentSearches: s.recent_searches || [],
  });
};

/** DELETE /api/recent-searches[?term=…] – clears all recent searches, or just one term. */
export const clearRecentSearches = (req, res) => {
  const term = String(req.query.term || '').trim();
  req.session.recent_searches = term ? (req.session.recent_searches || []).filter((s) => s !== term) : [];
  res.json({ success: true, recentSearches: req.session.recent_searches });
};
