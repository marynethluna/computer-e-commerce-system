/** Client-side mirrors of the server rules (server/services/passwordRules.js, authController.register). */
export const PASSWORD_RULES = [
  { id: 'len', label: 'At least 8 characters', test: (p) => p.length >= 8 },
  { id: 'upper', label: 'One uppercase letter (A–Z)', test: (p) => /[A-Z]/.test(p) },
  { id: 'lower', label: 'One lowercase letter (a–z)', test: (p) => /[a-z]/.test(p) },
  { id: 'num', label: 'One number (0–9)', test: (p) => /\d/.test(p) },
  { id: 'special', label: 'One special character (!@#$…)', test: (p) => /[^A-Za-z0-9]/.test(p) },
];
export const passwordOk = (p) => PASSWORD_RULES.every((r) => r.test(String(p || '')));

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
