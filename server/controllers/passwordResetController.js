/**
 * Forgot password (customers).
 *
 *   POST /api/auth/forgot   { login: email | 09XXXXXXXXX }
 *        → always the same answer (never reveals whether an account exists); if it does, a 6-digit code + a
 *          one-click link are sent by email (and SMS when the mobile number was entered) via services/messaging.
 *   POST /api/auth/reset/verify { login, code } | { token }   → checks the code without using it (step 2 → 3)
 *   POST /api/auth/reset    { login, code } | { token }, password, confirm_password
 *        → sets the new password, uses up the request, signs the account out everywhere.
 *
 * Security: only SHA-256 hashes of the code/token are stored · 15-minute expiry · single use · 5 wrong codes
 * lock the request · max 3 requests per account per 15 minutes · newer requests cancel older ones.
 *
 * Demo mode: when no delivery gateway is configured (MESSAGE_WEBHOOK_URL unset) and NODE_ENV is not
 * "production", the response also contains `demo_code` so the flow can be tested without a mail server.
 */
import crypto from 'node:crypto';
import bcrypt from 'bcryptjs';
import mongoose from 'mongoose';
import User from '../models/User.js';
import PasswordReset from '../models/PasswordReset.js';
import { asyncHandler } from '../helpers/asyncHandler.js';
import { sendMessage } from '../services/messaging.js';
import { passwordProblem, isValidEmail, isMobile } from '../services/passwordRules.js';

export const RESET_MINUTES = 15;
const MAX_ATTEMPTS = 5;
const MAX_REQUESTS = 3; // per account per RESET_MINUTES
const sha = (v) => crypto.createHash('sha256').update(String(v)).digest('hex');
const fail = (res, message, status = 422, extra = {}) => res.status(status).json({ success: false, message, ...extra });
const demoMode = () => !process.env.MESSAGE_WEBHOOK_URL && process.env.NODE_ENV !== 'production';

export const maskEmail = (e) => {
  const [u = '', d = ''] = String(e).split('@');
  return `${u.slice(0, 2)}${'•'.repeat(Math.max(1, u.length - 2))}@${d}`;
};
export const maskPhone = (p) => `${String(p).slice(0, 4)}•••${String(p).slice(-4)}`;

function parseLogin(raw) {
  const login = String(raw ?? '').trim();
  if (isValidEmail(login)) return { email: login.toLowerCase() };
  if (isMobile(login)) return { phone: login };
  return null;
}

const GENERIC = 'If an account matches, we sent a 6-digit code and a reset link. It expires in 15 minutes.';

/** POST /api/auth/forgot */
export const forgotPassword = asyncHandler(async (req, res) => {
  const q = parseLogin(req.body?.login);
  if (!q) return fail(res, 'Enter the email address or 11-digit mobile number (09XXXXXXXXX) of your account.');
  const user = await User.findOne(q);
  if (!user || user.is_active === false) return res.json({ success: true, message: GENERIC, expires_in: RESET_MINUTES * 60 });

  const since = new Date(Date.now() - RESET_MINUTES * 60e3);
  if ((await PasswordReset.countDocuments({ user_id: user._id, created_at: { $gte: since } })) >= MAX_REQUESTS)
    return res.json({ success: true, message: GENERIC, expires_in: RESET_MINUTES * 60 }); // same answer – no new code, no account probing

  const code = String(crypto.randomInt(0, 1_000_000)).padStart(6, '0');
  const token = crypto.randomBytes(32).toString('base64url');
  const bySms = Boolean(q.phone);
  const sentTo = bySms ? maskPhone(user.phone) : maskEmail(user.email);
  // a new request cancels older unused ones
  await PasswordReset.updateMany({ user_id: user._id, used_at: null }, { $set: { used_at: new Date() } });
  await PasswordReset.create({ user_id: user._id, code_hash: sha(code), token_hash: sha(token), channel: bySms ? 'sms' : 'email', sent_to: sentTo, expires_at: new Date(Date.now() + RESET_MINUTES * 60e3), ip: req.ip || '' });

  const link = `/reset-password?token=${token}`;
  const text = `Your HEXORA TECH password reset code is ${code}. It expires in ${RESET_MINUTES} minutes. If you didn't ask for this, ignore this message – your password stays the same.`;
  await sendMessage({ channel: 'email', to: user.email, subject: 'Reset your HEXORA TECH password', body: `${text}\n\nOr open this link to choose a new password: ${link}`, link, kind: 'password_reset' });
  if (bySms) await sendMessage({ channel: 'sms', to: user.phone, body: text, kind: 'password_reset' });

  res.json({
    success: true,
    message: GENERIC,
    sent_to: sentTo,
    expires_in: RESET_MINUTES * 60,
    ...(demoMode() ? { demo_code: code, demo_note: 'Demo mode – no email/SMS gateway is configured, so the code is shown here. Set MESSAGE_WEBHOOK_URL to deliver it for real.' } : {}),
  });
});

/** Finds the open request for { token } or { login, code }; counts wrong codes. Returns { reset, user } or sends an error. */
async function findReset(req, res) {
  const b = req.body || {};
  const now = new Date();
  if (b.token) {
    const reset = await PasswordReset.findOne({ token_hash: sha(b.token) });
    if (!reset || reset.used_at || reset.expires_at < now) return fail(res, 'This reset link has expired or was already used. Request a new code.', 410), null;
    const user = await User.findById(reset.user_id);
    return user ? { reset, user } : (fail(res, 'Account not found.', 404), null);
  }
  const q = parseLogin(b.login);
  const code = String(b.code ?? '').replace(/\D/g, '');
  if (!q || code.length !== 6) return fail(res, 'Enter the 6-digit code we sent you.'), null;
  const user = await User.findOne(q);
  const reset = user && (await PasswordReset.findOne({ user_id: user._id, used_at: null }).sort({ created_at: -1 }));
  if (!reset || reset.expires_at < now) return fail(res, 'This code has expired. Request a new one.', 410), null;
  if (reset.attempts >= MAX_ATTEMPTS) return fail(res, 'Too many wrong codes. Request a new one.', 429), null;
  if (sha(code) !== reset.code_hash) {
    reset.attempts += 1;
    await reset.save();
    const left = MAX_ATTEMPTS - reset.attempts;
    return fail(res, left > 0 ? `That code is not correct. ${left} attempt${left === 1 ? '' : 's'} left.` : 'Too many wrong codes. Request a new one.', left > 0 ? 422 : 429), null;
  }
  return { reset, user };
}

/** POST /api/auth/reset/verify – step 2 → 3 (code is checked, not used up) */
export const verifyReset = asyncHandler(async (req, res) => {
  const found = await findReset(req, res);
  if (!found) return;
  res.json({ success: true, message: 'Code verified. Choose a new password.', email: maskEmail(found.user.email), expires_at: found.reset.expires_at });
});

/** POST /api/auth/reset */
export const resetPassword = asyncHandler(async (req, res) => {
  const password = String(req.body?.password ?? '');
  const confirm = String(req.body?.confirm_password ?? '');
  // validate the new password before touching the request, so a typo doesn't burn an attempt
  if (!password || !confirm) return fail(res, 'Enter and confirm your new password.');
  if (password !== confirm) return fail(res, 'Passwords do not match.');
  if (passwordProblem(password)) return fail(res, passwordProblem(password));
  const found = await findReset(req, res);
  if (!found) return;
  const { reset, user } = found;
  const current = await User.findById(user._id).select('+password');
  if (await bcrypt.compare(password, current.password)) return fail(res, 'Choose a password you haven’t used for this account.');
  // single use: claim the request atomically (two tabs can't both reset)
  const claimed = await PasswordReset.findOneAndUpdate({ _id: reset._id, used_at: null }, { $set: { used_at: new Date() } });
  if (!claimed) return fail(res, 'This code was already used. Request a new one.', 410);
  current.password = await bcrypt.hash(password, 12);
  await current.save();
  // sign the account out everywhere (sessions live in the "sessions" collection – connect-mongo, stringify:false)
  await mongoose.connection.db.collection('sessions').deleteMany({ 'session.user_id': String(user._id) }).catch(() => {});
  await sendMessage({ channel: 'email', to: user.email, subject: 'Your HEXORA TECH password was changed', body: 'Your password was just reset. If this wasn’t you, contact us right away via live chat or call 0912 365 4789.', kind: 'password_changed' });
  res.json({ success: true, message: 'Your password has been reset. Log in with your new password.', redirect: '/login' });
});
