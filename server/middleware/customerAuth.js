/**
 * Port of Project A App\Http\Middleware\CustomerAuth ('customer.auth').
 * Laravel checks session()->has('user_id'); so do we (session-based auth, no JWT – exactly like Project A).
 *
 * A customer and an admin may be signed in at the same time in one browser – in different tabs. Each tab tells
 * the API which side it is used for (X-Tab-Role, see client/src/lib/tabRole.js). Calls from a tab that is being
 * used as the admin are refused here, so the customer's account, orders, checkout, cart and login can't be used
 * from the admin's tab (the mirror of adminAuth refusing customer tabs).
 */
export const fromAdminTab = (req) => req.get('X-Tab-Role') === 'admin' && Boolean(req.session?.admin_id);

export function notInAdminTab(req, res, next) {
  if (fromAdminTab(req)) return res.status(403).json({ success: false, message: 'Access denied. This tab is signed in as the admin – customer pages are for customer accounts only.', redirect: '/admin/dashboard' });
  return next();
}

export function customerAuth(req, res, next) {
  if (fromAdminTab(req)) return notInAdminTab(req, res, next);
  if (req.session?.user_id) return next();
  return res.status(401).json({ success: false, message: 'Please login first', redirect: '/login' });
}
