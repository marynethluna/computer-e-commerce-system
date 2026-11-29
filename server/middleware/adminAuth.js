/** Laravel 'admin.auth' equivalent – admins have their own session key, separate from customers. */
export function adminAuth(req, res, next) {
  if (req.session?.admin_id) return next();
  return res.status(401).json({ success: false, message: 'Admin login required', redirect: '/admin/login' });
}
