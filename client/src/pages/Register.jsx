import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { api } from '../lib/api';
import AuthCard, { Alert } from './AuthCard';
import { Field, PasswordInput, PasswordStrength, AddressSelect } from '../components/form/Fields';
import { emailProblem, mobileProblem, nameProblem, passwordProblem, digitsOnly } from '../lib/validators';
import { UserIcon, PinIcon, ShieldIcon } from '../components/Icons';

const TERMS_MSG = 'Please agree to the Terms of Service and Privacy Policy to continue.';

/** Server messages → the field they belong to, so the field is highlighted instead of a page-level alert. */
function fieldOf(msg = '') {
  const m = msg.toLowerCase();
  if (m.includes('terms')) return 'terms';
  if (m.includes('email')) return 'email';
  if (m.includes('phone') || m.includes('mobile')) return 'phone';
  if (m.includes('first name')) return 'first_name';
  if (m.includes('last name')) return 'last_name';
  if (m.includes('zip')) return 'zip';
  if (m.includes('do not match')) return 'confirm_password';
  if (m.includes('password')) return 'password';
  return null;
}
const EMPTY = { first_name: '', last_name: '', email: '', phone: '', street: '', region: '', city: '', province: '', zip: '', password: '', confirm_password: '' };

function validate(f) {
  const e = {};
  e.first_name = nameProblem(f.first_name, 'First name');
  e.last_name = nameProblem(f.last_name, 'Last name');
  e.email = emailProblem(f.email);
  e.phone = mobileProblem(f.phone);
  if (!f.street.trim()) e.street = 'Enter your house number, street and barangay.';
  if (!f.region) e.region = 'Select your region.';
  if (!f.province) e.province = 'Select your province.';
  if (!f.city) e.city = 'Select your city or municipality.';
  if (!/^\d{4}$/.test(f.zip)) e.zip = 'ZIP code must be 4 digits.';
  if (passwordProblem(f.password)) e.password = passwordProblem(f.password);
  if (!f.confirm_password) e.confirm_password = 'Please confirm your password.';
  else if (f.confirm_password !== f.password) e.confirm_password = 'Passwords do not match.';
  return Object.fromEntries(Object.entries(e).filter(([, v]) => v));
}

function Section({ icon: Icon, title, children }) {
  return (
    <fieldset className="space-y-4">
      <legend className="mb-4 flex w-full items-center gap-2 border-b border-line pb-2.5 text-sm font-semibold uppercase tracking-wider text-muted">
        <Icon className="h-4 w-4 text-primary" /> {title}
      </legend>
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">{children}</div>
    </fieldset>
  );
}

/** Register → POST /api/auth/register (server re-validates every rule). */
export default function Register() {
  const navigate = useNavigate();
  const [form, setForm] = useState(EMPTY);
  const [touched, setTouched] = useState({});
  const [accept, setAccept] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(null); // only for problems that belong to no field (e.g. network)
  const [serverErr, setServerErr] = useState({}); // { field: message } from the API
  const [termsErr, setTermsErr] = useState('');

  const errors = validate(form);
  const show = (k) => (touched[k] || touched.__all ? errors[k] : '') || serverErr[k] || '';
  const set = (k, transform) => (e) => {
    setForm((f) => ({ ...f, [k]: transform ? transform(e.target.value) : e.target.value }));
    if (serverErr[k]) setServerErr((x) => ({ ...x, [k]: '' }));
  };
  const blur = (k) => () => setTouched((t) => ({ ...t, [k]: true }));
  const inv = (k) => (show(k) ? 'border-danger' : '');

  const submit = async (e) => {
    e.preventDefault();
    setTouched({ __all: true });
    setError(null);
    setTermsErr(accept ? '' : TERMS_MSG);
    const focusFirst = () => setTimeout(() => {
      const el = document.querySelector('form [aria-invalid="true"]');
      el?.scrollIntoView({ behavior: 'smooth', block: 'center' });
      el?.focus({ preventScroll: true });
    }, 0);
    if (Object.keys(errors).length || !accept) return focusFirst();
    setBusy(true);
    try {
      const d = await api.post('/auth/register', { ...form, email: form.email.trim(), accept_terms: accept });
      navigate('/login', { state: { flash: { type: 'success', message: d.message } } });
    } catch (err) {
      const field = fieldOf(err.message);
      if (field === 'terms') setTermsErr(err.message);
      else if (field) setServerErr((x) => ({ ...x, [field]: err.message }));
      else {
        setError(err.message);
        window.scrollTo({ top: 0, behavior: 'smooth' });
      }
      if (field) focusFirst();
    } finally {
      setBusy(false);
    }
  };

  const input = (k, props = {}) => (
    <input id={k} className={`field h-11 ${inv(k)}`} value={form[k]} onChange={set(k)} onBlur={blur(k)} aria-invalid={Boolean(show(k)) || undefined} {...props} />
  );

  return (
    <AuthCard wide pill="Create account" title="Join HEXORA TECH" subtitle="Create an account for faster checkout, order tracking and exclusive coupons on PC components and gaming gear.">
      <Alert message={error} title="Registration failed" onClose={() => setError(null)} />
      <form onSubmit={submit} noValidate className="space-y-8">
        <Section icon={UserIcon} title="Personal information">
          <Field label="First name" htmlFor="first_name" error={show('first_name')} quiet={!serverErr.first_name} required>{input('first_name', { placeholder: 'Juan', autoComplete: 'given-name', maxLength: 50 })}</Field>
          <Field label="Last name" htmlFor="last_name" error={show('last_name')} quiet={!serverErr.last_name} required>{input('last_name', { placeholder: 'Dela Cruz', autoComplete: 'family-name', maxLength: 50 })}</Field>
          <Field label="Email address" htmlFor="email" error={show('email')} quiet={!serverErr.email} required>
            {input('email', { type: 'email', placeholder: 'juan.delacruz@gmail.com', autoComplete: 'email', maxLength: 100 })}
          </Field>
          <Field label="Mobile number" htmlFor="phone" error={show('phone')} quiet={!serverErr.phone} required>
            <input id="phone" className={`field h-11 ${inv('phone')}`} type="tel" inputMode="numeric" placeholder="09123456789" autoComplete="tel" maxLength={11} value={form.phone} onChange={set('phone', (v) => digitsOnly(v, 11))} onBlur={blur('phone')} aria-invalid={Boolean(show('phone')) || undefined} />
          </Field>
        </Section>

        <Section icon={PinIcon} title="Delivery address">
          <Field label="House no., street & barangay" htmlFor="street" error={show('street')} quiet={!serverErr.street} className="sm:col-span-2" required>
            {input('street', { placeholder: 'Blk 1 Lot 2, Paragon Village, Brgy. Cabuco', autoComplete: 'street-address', maxLength: 150 })}
          </Field>
          <AddressSelect
            idPrefix="reg"
            quiet
            region={form.region}
            province={form.province}
            city={form.city}
            errors={{ region: show('region'), province: show('province'), city: show('city') }}
            onChange={({ region, province, city }) => {
              setForm((f) => ({ ...f, region, province, city }));
              setTouched((t) => ({ ...t, region: true, ...(province ? { province: true } : {}), ...(city ? { city: true } : {}) }));
            }}
          />
          <Field label="ZIP code" htmlFor="zip" error={show('zip')} quiet={!serverErr.zip} required>
            <input id="zip" className={`field h-11 ${inv('zip')}`} inputMode="numeric" placeholder="4114" maxLength={4} autoComplete="postal-code" value={form.zip} onChange={set('zip', (v) => digitsOnly(v, 4))} onBlur={blur('zip')} aria-invalid={Boolean(show('zip')) || undefined} />
          </Field>
        </Section>

        <Section icon={ShieldIcon} title="Account security">
          <Field label="Password" htmlFor="password" error={show('password')} quiet={!serverErr.password} required>
            <PasswordInput id="password" placeholder="At least 8 characters" value={form.password} onChange={set('password')} onBlur={blur('password')} invalid={Boolean(show('password'))} />
          </Field>
          <Field label="Confirm password" htmlFor="confirm_password" error={show('confirm_password')} quiet={!serverErr.confirm_password} required>
            <PasswordInput id="confirm_password" placeholder="Re-enter your password" value={form.confirm_password} onChange={set('confirm_password')} onBlur={blur('confirm_password')} invalid={Boolean(show('confirm_password'))} />
          </Field>
          <div className="rounded-xl border border-line bg-subtle p-3.5 sm:col-span-2">
            <p className="text-xs font-semibold text-fg">Password strength</p>
            <PasswordStrength value={form.password} />
          </div>
        </Section>

        <div className="space-y-4">
          <div>
          <label className={`flex items-start gap-2.5 rounded-lg text-sm text-muted ${termsErr ? 'border border-danger bg-danger-soft px-3 py-2.5' : ''}`}>
            <input id="accept_terms" type="checkbox" checked={accept} onChange={(e) => { setAccept(e.target.checked); if (e.target.checked) setTermsErr(''); }} className={`mt-0.5 h-4 w-4 accent-primary ${termsErr ? 'outline outline-2 outline-offset-1 outline-danger' : ''}`} aria-invalid={Boolean(termsErr) || undefined} aria-describedby={termsErr ? 'accept_terms-err' : undefined} />
            <span>I agree to the <Link to="/terms" className="font-medium text-primary-ink hover:text-primary-hover">Terms of Service</Link> and <Link to="/privacy" className="font-medium text-primary-ink hover:text-primary-hover">Privacy Policy</Link>.</span>
          </label>
          {termsErr && <p id="accept_terms-err" role="alert" className="mt-1.5 text-xs font-medium text-danger">{termsErr}</p>}
          </div>
          <button disabled={busy} className="btn btn-primary h-12 w-full text-[15px]">{busy ? 'Creating account…' : 'Create account'}</button>
          <p className="text-center text-sm text-muted">Already have an account? <Link to="/login" className="font-medium text-primary-ink hover:text-primary-hover">Log in</Link></p>
        </div>
      </form>
    </AuthCard>
  );
}
