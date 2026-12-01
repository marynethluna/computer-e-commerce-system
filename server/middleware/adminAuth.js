/**
 * Laravel 'admin.auth' equivalent – admins have their own session key (admin_id), separate from customers.
 *
 * A customer and an admin may be signed in at the same time in one browser – in different tabs. Each tab tells
 * the API which side it is used for (X-Tab-Role, see client/src/lib/tabRole.js): calls from a tab that is being
 * used as a signed-in customer are refused, so the admin panel can't be opened from the customer's tab.
 */
export function adminAuth(req, res, next) {
  if (req.get('X-Tab-Role') === 'customer' && req.session?.user_id) return res.status(403).json({ success: false, message: 'Access denied. Admin pages are for store staff only.', redirect: '/' });
  if (req.session?.admin_id) return next();
  return res.status(401).json({ success: false, message: 'Admin login required', redirect: '/admin/login' });
}
