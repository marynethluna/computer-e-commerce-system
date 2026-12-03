/**
 * Password policy shared by customer registration, change password (customer + admin profile) and Forgot Password.
 *
 * REQUIRED: at least PASSWORD_MIN (8) characters – nothing else. Upper/lowercase letters, numbers and symbols are NOT
 * required; they only raise the strength shown to the user while typing (passwordStrength, mirrored 1:1 in
 * client/src/lib/validators.js so the browser and the API always agree).
 */
export const PASSWORD_MIN = 8;

/** Length in characters (an emoji or "ñ" counts as one). */
export const passwordLength = (pw) => [...String(pw ?? '')].length;

/** Returns '' when valid, otherwise the message to show. */
export function passwordProblem(pw) {
  return passwordLength(pw) >= PASSWORD_MIN ? '' : `Password must be at least ${PASSWORD_MIN} characters.`;
}

const COMMON = new Set(['password', 'password1', 'password123', '12345678', '123456789', '1234567890', '87654321', '11111111', '00000000', 'qwertyui', 'qwerty123', 'qwertyuiop', 'iloveyou', 'abcdefgh', 'abc12345', 'letmein1', 'welcome1', 'admin123', 'passw0rd', 'sunshine', 'football', 'baseball', 'princess', 'monkey12', 'hexora2026', 'hexoratech']);

/** "aaaaaaaa", "12345678", "abcdefgh", "98765432" … – one repeated character or one straight run. */
function trivial(pw) {
  const s = String(pw).toLowerCase();
  if (new Set(s).size <= 2) return true;
  let up = true;
  let down = true;
  for (let i = 1; i < s.length; i++) {
    const d = s.charCodeAt(i) - s.charCodeAt(i - 1);
    if (d !== 1) up = false;
    if (d !== -1) down = false;
  }
  return up || down;
}

/**
 * Strength meter (advice only – never blocks a valid password).
 *   level 0 'Too short' (< 8) · 1 'Weak' · 2 'Medium' · 3 'Strong'
 * points = kinds of characters used (lowercase, uppercase, number, symbol: 1–4) + 1 at 12+ characters + 1 at 16+.
 * Strong = 5+ points, or all four kinds at 10+ characters · Medium = 3–4 points · Weak = fewer, or a common /
 * repeated / sequential password.
 */
export function passwordStrength(pw) {
  const s = String(pw ?? '');
  const length = passwordLength(s);
  const checks = { length: length >= PASSWORD_MIN, lower: /[a-z]/.test(s), upper: /[A-Z]/.test(s), number: /\d/.test(s), symbol: /[^A-Za-z0-9\s]/.test(s) || /\s/.test(s.trim()), long: length >= 12 };
  const variety = ['lower', 'upper', 'number', 'symbol'].filter((k) => checks[k]).length;
  const points = variety + (length >= 12 ? 1 : 0) + (length >= 16 ? 1 : 0);
  let level;
  if (!length) level = 0;
  else if (length < PASSWORD_MIN) level = 0;
  else if (COMMON.has(s.toLowerCase()) || trivial(s)) level = 1;
  else if (points >= 5 || (variety === 4 && length >= 10)) level = 3;
  else if (points >= 3) level = 2;
  else level = 1;
  return { level, label: ['Too short', 'Weak', 'Medium', 'Strong'][level], points, variety, length, checks };
}

export const EMAIL_RE = /^[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}$/;
export const isValidEmail = (email) => {
  const e = String(email || '').trim();
  if (!EMAIL_RE.test(e)) return false;
  const [local, domain] = e.split('@');
  return /[a-zA-Z0-9]/.test(local) && !/^[.-]|[.-]$/.test(local) && !local.includes('..') && !/^[.-]|[.-]$|\.\./.test(domain);
};
export const isMobile = (v) => /^09\d{9}$/.test(String(v || ''));
