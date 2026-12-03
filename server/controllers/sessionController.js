import crypto from 'node:crypto';
import { signSid, SESSION_SECRET } from '../middleware/tabSession.js';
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

/**
 * POST /api/session/fork – a DUPLICATED browser tab (it starts with a copy of the other tab's sessionStorage) asks for
 * its own copy of the session: same account and cart to begin with, then fully independent – logging out or switching
 * account in either tab no longer affects the other. Returns { sid } (the signed id the tab sends as X-Session-Id).
 */
export const forkSession = async (req, res) => {
  if (!req.tabSession || !req.sessionStore) return res.json({ success: true, sid: null });
  const data = JSON.parse(JSON.stringify(req.session || {}));
  const keys = Object.keys(data).filter((k) => k !== 'cookie');
  if (!keys.length) return res.json({ success: true, sid: null }); // nothing to copy → the tab starts a fresh session
  const id = crypto.randomBytes(24).toString('base64url');
  await new Promise((resolve, reject) => req.sessionStore.set(id, data, (e) => (e ? reject(e) : resolve())));
  res.json({ success: true, sid: signSid(id, SESSION_SECRET()) });
};
