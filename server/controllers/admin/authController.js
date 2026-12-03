/** Port of Project A Admin\AuthController (login/logout/profile). Session key: admin_id. */
import bcrypt from 'bcryptjs';
import Admin from '../../models/Admin.js';
import { asyncHandler } from '../../helpers/asyncHandler.js';
import { regenerateKeep } from '../../helpers/session.js';
import { saveDataUrl, removeUpload } from '../../helpers/uploads.js';
import { passwordProblem, isValidEmail } from '../../services/passwordRules.js';

const fail = (res, message, status = 422) => res.status(status).json({ success: false, message });

export const login = asyncHandler(async (req, res) => {
  if (req.get('X-Tab-Role') === 'customer' && req.session?.user_id) return fail(res, 'Access denied. Admin pages are for store staff only.', 403);
  const email = String(req.body?.email ?? '').trim().toLowerCase();
  const password = String(req.body?.password ?? '');
  if (!email || !password) return fail(res, 'Please enter your email and password.');
  const admin = await Admin.findOne({ email }).select('+password');
  if (!admin || !(await bcrypt.compare(password, admin.password))) return fail(res, 'Invalid admin credentials.', 401);
  if (req.tabSession) {
    // per-tab sessions: one account per tab – signing in as the admin here ends a customer login in THIS tab only
    for (const k of ['user_id', 'first_name', 'last_name', 'email', 'profile_picture', 'cart', 'selected_cart', 'applied_promo', 'chat_key', 'chat_name', 'customer_login_redirect']) delete req.session[k];
  }
  req.session.admin_id = String(admin._id);
  await regenerateKeep(req);
  res.json({ success: true, admin: admin.toJSON(), redirect: '/admin/dashboard' });
});

/** Only the admin keys are removed (per-tab sessions: only this tab is signed out). */
export const logout = asyncHandler(async (req, res) => {
  delete req.session.admin_id;
  await new Promise((r) => req.session.save(() => r()));
  res.json({ success: true, redirect: '/admin/login' });
});

export const me = asyncHandler(async (req, res) => {
  // customer: a customer is signed in too – a tab that is being used as that customer gets "Access denied" (client/src/lib/tabRole.js)
  const customer = Boolean(req.session?.user_id);
  if (req.get('X-Tab-Role') === 'customer' && customer) return res.json({ isAdmin: false, admin: null, customer });
  if (!req.session?.admin_id) return res.json({ isAdmin: false, admin: null, customer });
  const admin = await Admin.findById(req.session.admin_id);
  if (!admin) { delete req.session.admin_id; return res.json({ isAdmin: false, admin: null, customer }); }
  res.json({ isAdmin: true, admin, customer });
});

/** PUT /api/admin/profile { first_name, last_name, email, current_password?, new_password?, confirm_password? } */
export const updateProfile = asyncHandler(async (req, res) => {
  const b = req.body || {};
  const admin = await Admin.findById(req.session.admin_id).select('+password');
  const first_name = String(b.first_name ?? '').trim(), last_name = String(b.last_name ?? '').trim(), email = String(b.email ?? '').trim().toLowerCase();
  if (!/^[\p{L}\s\-.']{1,50}$/u.test(first_name)) return fail(res, 'First name may contain letters only.');
  if (last_name && !/^[\p{L}\s\-.']{1,50}$/u.test(last_name)) return fail(res, 'Last name may contain letters only.');
  if (!isValidEmail(email)) return fail(res, 'Please enter a valid email address.');
  if (await Admin.exists({ email, _id: { $ne: admin._id } })) return fail(res, 'That email is already used by another admin.');
  if (b.new_password) {
    if (!(await bcrypt.compare(String(b.current_password || ''), admin.password))) return fail(res, 'Current password is incorrect.');
    if (b.new_password !== b.confirm_password) return fail(res, 'New passwords do not match.');
    const problem = passwordProblem(b.new_password);
    if (problem) return fail(res, problem);
    admin.password = await bcrypt.hash(String(b.new_password), 12);
  }
  Object.assign(admin, { first_name, last_name, email });
  await admin.save();
  res.json({ success: true, message: b.new_password ? 'Profile and password updated.' : 'Profile updated.', admin: admin.toJSON() });
});

export const uploadAvatar = asyncHandler(async (req, res) => {
  const url = await saveDataUrl(req.body?.image, 'avatars');
  if (!url) return fail(res, 'Please choose an image.');
  const admin = await Admin.findById(req.session.admin_id);
  await removeUpload(admin.profile_picture);
  admin.profile_picture = url;
  await admin.save();
  res.json({ success: true, message: 'Profile picture updated.', admin });
});
export const removeAvatar = asyncHandler(async (req, res) => {
  const admin = await Admin.findById(req.session.admin_id);
  await removeUpload(admin.profile_picture);
  admin.profile_picture = '';
  await admin.save();
  res.json({ success: true, message: 'Profile picture removed.', admin });
});
