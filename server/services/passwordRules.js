/** Strong-password policy shared by register, change password and admin profile. */
export const PASSWORD_RULES = [
  [/.{8,}/, 'at least 8 characters'],
  [/[A-Z]/, 'an uppercase letter'],
  [/[a-z]/, 'a lowercase letter'],
  [/\d/, 'a number'],
  [/[^A-Za-z0-9]/, 'a special character'],
];
/** Returns '' when valid, otherwise a sentence listing what is missing. */
export function passwordProblem(pw) {
  const missing = PASSWORD_RULES.filter(([re]) => !re.test(String(pw || ''))).map(([, label]) => label);
  return missing.length ? `Password must contain ${missing.join(', ')}.` : '';
}
export const EMAIL_RE = /^[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}$/;
export const isValidEmail = (email) => {
  const e = String(email || '').trim();
  if (!EMAIL_RE.test(e)) return false;
  const [local, domain] = e.split('@');
  return /[a-zA-Z0-9]/.test(local) && !/^[.-]|[.-]$/.test(local) && !local.includes('..') && !/^[.-]|[.-]$|\.\./.test(domain);
};
export const isMobile = (v) => /^09\d{9}$/.test(String(v || ''));
