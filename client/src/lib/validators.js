/**
 * Password policy – a 1:1 copy of server/services/passwordRules.js (keep them identical).
 * Required: at least 8 characters, nothing else. Character variety only raises the strength meter.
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
export const passwordOk = (p) => !passwordProblem(p);

/** name@example.com – letters or numbers required before @, no leading/trailing/double dots. */
export function emailProblem(email) {
  const e = String(email || '').trim();
  if (!e) return 'Email is required.';
  if (!/^[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}$/.test(e)) return 'Use a valid email format, e.g. name@example.com.';
  const [local, domain] = e.split('@');
  if (!/[a-zA-Z0-9]/.test(local)) return 'Email must have letters or numbers before the @ symbol.';
  if (/^[.-]|[.-]$/.test(local) || local.includes('..')) return 'Email cannot start or end with a dot, or contain “..”.';
  if (/^[.-]|[.-]$|\.\./.test(domain)) return 'Email domain must be valid, e.g. example.com.';
  return '';
}
export const mobileProblem = (v) => (/^09\d{9}$/.test(String(v || '')) ? '' : 'Enter exactly 11 digits starting with 09, e.g. 09123456789.');
export const digitsOnly = (v, max) => String(v || '').replace(/\D/g, '').slice(0, max);
export const nameProblem = (v, label) => (/^[\p{L}\s\-.']{1,50}$/u.test(String(v || '').trim()) ? '' : `${label} may contain letters, spaces, dots and hyphens only.`);

/** Reads an image File as a data URL (≤ 3 MB, JPG/PNG/WebP) for the JSON upload endpoints. */
export function readImage(file) {
  return new Promise((resolve, reject) => {
    if (!file) return reject(new Error('No file selected.'));
    if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.type)) return reject(new Error('Please choose a JPG, PNG or WebP image.'));
    if (file.size > 3 * 1024 * 1024) return reject(new Error('Image is too large (max 3 MB).'));
    const r = new FileReader();
    r.onload = () => resolve(r.result);
    r.onerror = () => reject(new Error('Could not read the file.'));
    r.readAsDataURL(file);
  });
}

/**
 * Photo for reviews / returns: JPG, PNG or WebP up to 10 MB in, downscaled in the browser to ≤ 1600 px
 * and re-encoded as JPEG (≈ 200–600 KB) so several photos fit in one JSON request (no native deps on the server).
 */
export async function compressImage(file, maxSide = 1600, quality = 0.82) {
  if (!file) throw new Error('No file selected.');
  if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.type)) throw new Error('Please choose a JPG, PNG or WebP image.');
  if (file.size > 10 * 1024 * 1024) throw new Error('Image is too large (max 10 MB).');
  const url = URL.createObjectURL(file);
  try {
    const img = await new Promise((resolve, reject) => {
      const i = new Image();
      i.onload = () => resolve(i);
      i.onerror = () => reject(new Error('Could not read the image.'));
      i.src = url;
    });
    const scale = Math.min(1, maxSide / Math.max(img.naturalWidth, img.naturalHeight));
    const canvas = document.createElement('canvas');
    canvas.width = Math.max(1, Math.round(img.naturalWidth * scale));
    canvas.height = Math.max(1, Math.round(img.naturalHeight * scale));
    const ctx = canvas.getContext('2d');
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
    const out = canvas.toDataURL('image/jpeg', quality);
    if (out.length > 4 * 1024 * 1024) throw new Error('Image is too large after compression. Try a smaller photo.');
    return out;
  } finally {
    URL.revokeObjectURL(url);
  }
}
