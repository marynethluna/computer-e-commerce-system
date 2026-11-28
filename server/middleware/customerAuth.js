/**
 * Port of Project A App\Http\Middleware\CustomerAuth ('customer.auth').
 * Laravel checks session()->has('user_id'); so do we (session-based auth, no JWT – exactly like Project A).
 */
export function customerAuth(req, res, next) {
  if (req.session?.user_id) return next();
  return res.status(401).json({ success: false, message: 'Please login first', redirect: '/login' });
}
