/** Port of Project A AuthController (session-based customer auth – NOT JWT/Sanctum). */
import bcrypt from 'bcryptjs';
import User from '../models/User.js';
import CustomerAddress from '../models/CustomerAddress.js';
import { asyncHandler } from '../helpers/asyncHandler.js';
import { regenerateKeep, destroySession } from '../helpers/session.js';
import { mongoRepo } from '../services/mongoRepo.js';
import { mergeGuestCart, countUnique } from '../services/cartService.js';
import { passwordProblem } from '../services/passwordRules.js';

const fail = (res, message, status = 422) => res.status(status).json({ success: false, message });

/** POST /api/auth/login  { login: email|11-digit mobile, password, redirect?: 'cart' } */
export const login = asyncHandler(async (req, res) => {
  const loginInput = String(req.body?.login ?? '').trim();
  const password = String(req.body?.password ?? '');
  if (req.body?.redirect === 'cart') req.session.customer_login_redirect = '/cart'; // AuthController::showLogin

  if (!loginInput || !password) return fail(res, 'Please enter your email or mobile number and password.');

  const isEmail = /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(loginInput);
  const user = await User.findOne(isEmail ? { email: loginInput.toLowerCase() } : { phone: loginInput }).select('+password');

  if (!user || !(await bcrypt.compare(password, user.password))) {
    return fail(res, 'Invalid email/mobile number or password.', 401);
  }
  if (user.is_active === false) return fail(res, 'This account has been deactivated. Please contact HEXORA TECH support.', 403);

  const userId = String(user._id);
  if (req.tabSession) delete req.session.admin_id; // per-tab sessions: one account per tab
  req.session.user_id = userId;
  req.session.first_name = user.first_name;
  req.session.last_name = user.last_name;
  req.session.email = user.email;
  req.session.profile_picture = user.profile_picture || '';

  const guestCart = req.session.cart || [];
  await mergeGuestCart(req.session, userId, guestCart, mongoRepo); // CartHelper::mergeGuestCart

  await regenerateKeep(req); // $request->session()->regenerate()

  const redirect = req.session.customer_login_redirect || '/products'; // session()->pull(...)
  delete req.session.customer_login_redirect;

  res.json({
    success: true,
    redirect,
    user: { id: userId, first_name: user.first_name, last_name: user.last_name, email: user.email },
    cartCount: countUnique(req.session.cart),
  });
});

/** POST /api/auth/register – same validation rules & messages as Project A */
export const register = asyncHandler(async (req, res) => {
  const b = req.body || {};
  const t = (k) => String(b[k] ?? '').trim();
  const first_name = t('first_name');
  const last_name = t('last_name');
  const email = t('email');
  const phone = t('phone');
  const street = t('street');
  const city = t('city');
  const region = t('region').slice(0, 80);
  const province = t('province');
  const zip = t('zip');
  const password = String(b.password ?? '');
  const confirm = String(b.confirm_password ?? '');
  const accept = Boolean(b.accept_terms);

  if (!first_name || !last_name || !email || !phone || !street || !city || !province || !zip || !password || !confirm)
    return fail(res, 'Please fill in all required fields.');
  if (!accept) return fail(res, 'You must agree to the Terms of Service and Privacy Policy.');
  if (!/^[a-zA-Z0-9._%+\-]+@[a-zA-Z0-9.\-]+\.[a-zA-Z]{2,}$/.test(email))
    return fail(res, 'Invalid email format. Use standard format like name@example.com');
  const [local = '', domain = ''] = email.split('@');
  if (!/[a-zA-Z0-9]/.test(local))
    return fail(res, 'Email must contain letters or numbers before @. Example: john@example.com, not !!!@example.com');
  if (/^[.\-]|[.\-]$/.test(local) || local.includes('..'))
    return fail(res, 'Email cannot start/end with dot or hyphen, nor have consecutive dots. Example: john.doe@example.com');
  if (/^[.\-]|[.\-]$|\.\./.test(domain) || !domain.includes('.')) return fail(res, 'Email domain must be valid, e.g., example.com');
  if (!/^[\p{L}\s\-.']{1,50}$/u.test(first_name)) return fail(res, 'First name must contain letters only.');
  if (!/^[\p{L}\s\-.']{1,50}$/u.test(last_name)) return fail(res, 'Last name must contain letters only.');
  if (!/^09\d{9}$/.test(phone)) return fail(res, 'Mobile number must be exactly 11 digits and start with 09 (e.g. 09123456789).');
  if (!/^\d{4}$/.test(zip)) return fail(res, 'Please enter a valid 4-digit ZIP Code.');
  if (password !== confirm) return fail(res, 'Passwords do not match.');
  if (passwordProblem(password)) return fail(res, passwordProblem(password));
  if (await User.exists({ email: email.toLowerCase() })) return fail(res, 'Email already registered.');
  if (await User.exists({ phone })) return fail(res, 'Phone number already registered.');

  const user = await User.create({
    first_name,
    last_name,
    email,
    phone,
    address: `${street}, ${city}, ${province} ${zip}`,
    password: await bcrypt.hash(password, 12),
  });
  await CustomerAddress.create({ user_id: user._id, label: 'Default', address: street, city, region, province, zip, is_default: true });

  res.status(201).json({
    success: true,
    message: 'Your account has been created successfully. You can now sign in.',
    redirect: '/login',
  });
});

/** GET|POST /api/auth/logout – forget user keys + flush session (guest cart is cleared; DB cart remains) */
export const logout = asyncHandler(async (req, res) => {
  const adminId = req.session?.admin_id;
  if (adminId) {
    // an admin is signed in too (admin panel in another tab) – end only the customer part, keep the admin signed in
    await new Promise((resolve, reject) => req.session.regenerate((e) => (e ? reject(e) : resolve())));
    req.session.admin_id = adminId;
    await new Promise((resolve) => req.session.save(() => resolve()));
    return res.json({ success: true, redirect: '/' });
  }
  await destroySession(req);
  res.clearCookie(process.env.SESSION_NAME || 'luntiang_session');
  res.json({ success: true, redirect: '/' });
});
