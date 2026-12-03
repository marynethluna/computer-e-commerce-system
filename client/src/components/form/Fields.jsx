import { useState } from 'react';
import { EyeIcon, EyeOffIcon, CheckIcon, StarIcon, CloseIcon } from '../Icons';
import { PASSWORD_MIN, passwordStrength, readImage } from '../../lib/validators';
import { REGION_NAMES, provincesOf, regionOf, citiesOf } from '../../config/locations';

/** Label + control + inline error/help. `quiet` hides the message text (the red border alone marks the error). */
export function Field({ label, htmlFor, error, help, required, quiet = false, className = '', children }) {
  return (
    <div className={className}>
      {label && (
        <label htmlFor={htmlFor} className="mb-1.5 block text-sm font-medium text-fg">
          {label} {required && <span className="text-danger" aria-hidden="true">*</span>}
        </label>
      )}
      {children}
      {quiet ? null : error ? <p className="mt-1.5 text-xs font-medium text-danger" role="alert">{error}</p> : help ? <p className="mt-1.5 text-xs text-muted">{help}</p> : null}
    </div>
  );
}

/** Password input with show/hide eye toggle. */
export function PasswordInput({ id, value, onChange, placeholder, autoComplete = 'new-password', invalid, ...rest }) {
  const [show, setShow] = useState(false);
  return (
    <div className="relative">
      <input
        id={id}
        type={show ? 'text' : 'password'}
        value={value}
        onChange={onChange}
        placeholder={placeholder}
        autoComplete={autoComplete}
        aria-invalid={invalid || undefined}
        className={`field pr-11 ${invalid ? 'border-danger' : ''}`}
        {...rest}
      />
      <button
        type="button"
        onClick={() => setShow((s) => !s)}
        className="absolute inset-y-0 right-0 flex w-11 items-center justify-center rounded-r-[10px] text-muted hover:text-fg"
        aria-label={show ? 'Hide password' : 'Show password'}
        aria-pressed={show}
      >
        {show ? <EyeOffIcon className="h-[18px] w-[18px]" /> : <EyeIcon className="h-[18px] w-[18px]" />}
      </button>
    </div>
  );
}

const STRENGTH_TONE = [
  { bar: 'bg-danger', text: 'text-danger' }, // too short
  { bar: 'bg-danger', text: 'text-danger' }, // weak
  { bar: 'bg-warning', text: 'text-warning' }, // medium
  { bar: 'bg-success', text: 'text-success' }, // strong
];
const STRENGTH_HINT = ['', 'Easy to guess – add more characters or mix in other kinds.', 'Good – a little longer or more varied makes it strong.', 'Great password.'];
const TIPS = [
  ['upper', 'Uppercase letter'],
  ['lower', 'Lowercase letter'],
  ['number', 'Number'],
  ['symbol', 'Symbol or space'],
  ['long', '12+ characters'],
];

/**
 * Live password strength meter (Weak / Medium / Strong). The ONLY requirement is the minimum length
 * (8 characters); the character tips are suggestions that raise the strength, not rules.
 * Same scoring as the server (passwordStrength in lib/validators.js ↔ server/services/passwordRules.js).
 */
export function PasswordStrength({ value, id }) {
  const s = passwordStrength(value);
  const tone = STRENGTH_TONE[s.level];
  const typed = s.length > 0;
  return (
    <div className="mt-2 space-y-2" id={id}>
      <div className="flex items-center gap-3">
        <div className="flex flex-1 gap-1" role="meter" aria-label="Password strength" aria-valuemin={0} aria-valuemax={3} aria-valuenow={s.level} aria-valuetext={typed ? s.label : 'Not entered'}>
          {[1, 2, 3].map((n) => (
            <span key={n} className={`h-1.5 flex-1 rounded-full transition-colors duration-200 ${typed && s.level >= n ? tone.bar : typed && s.level === 0 && n === 1 ? 'bg-danger/40' : 'bg-line'}`} />
          ))}
        </div>
        <span className={`w-20 shrink-0 text-right text-xs font-semibold ${typed ? tone.text : 'text-faint'}`} aria-live="polite">{typed ? s.label : 'Strength'}</span>
      </div>
      <p className={`flex items-center gap-1.5 text-xs ${s.checks.length ? 'text-success' : typed ? 'text-danger' : 'text-muted'}`}>
        <span className={`flex h-4 w-4 shrink-0 items-center justify-center rounded-full ${s.checks.length ? 'bg-success text-on-primary' : 'border border-line'}`}>{s.checks.length && <CheckIcon className="h-2.5 w-2.5" />}</span>
        At least {PASSWORD_MIN} characters <span className="text-faint">(required{typed && !s.checks.length ? ` · ${PASSWORD_MIN - s.length} more` : ''})</span>
      </p>
      <div>
        <p className="text-[11px] text-muted">{typed && s.level > 0 ? STRENGTH_HINT[s.level] : 'Make it stronger with (optional):'}</p>
        <ul className="mt-1 flex flex-wrap gap-1.5" aria-label="Optional ways to make the password stronger">
          {TIPS.map(([k, label]) => (
            <li key={k} className={`inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[11px] transition-colors ${s.checks[k] ? 'border-success/40 bg-success-soft text-success' : 'border-line text-muted'}`}>
              {s.checks[k] && <CheckIcon className="h-2.5 w-2.5" />}
              {label}
            </li>
          ))}
        </ul>
      </div>
    </div>
  );
}

/** @deprecated old name – the policy is now "8+ characters" with a strength meter. */
export const PasswordChecklist = PasswordStrength;

/**
 * Region + Province + City dropdowns (each list follows the one before it). Renders three <Field>s so the parent grid
 * decides the layout. Addresses saved before regions existed have no region – it is derived from the province.
 */
export function AddressSelect({ region, province, city, onChange, errors = {}, idPrefix = 'addr', required = true, quiet = false }) {
  const reg = region || regionOf(province);
  const provinces = provincesOf(reg);
  const cities = citiesOf(province);
  const cls = (k) => `field cursor-pointer ${errors[k] ? 'border-danger' : ''}`;
  return (
    <>
      <Field label="Region" htmlFor={`${idPrefix}-region`} error={errors.region} required={required} quiet={quiet}>
        <select id={`${idPrefix}-region`} aria-invalid={Boolean(errors.region) || undefined} className={cls('region')} value={reg} onChange={(e) => onChange({ region: e.target.value, province: '', city: '' })}>
          <option value="">Select region</option>
          {REGION_NAMES.map((r) => <option key={r} value={r}>{r}</option>)}
        </select>
      </Field>
      <Field label="Province" htmlFor={`${idPrefix}-province`} error={errors.province} required={required} quiet={quiet}>
        <select id={`${idPrefix}-province`} aria-invalid={Boolean(errors.province) || undefined} className={cls('province')} value={province} onChange={(e) => onChange({ region: reg || regionOf(e.target.value), province: e.target.value, city: '' })} disabled={!reg}>
          <option value="">{reg ? 'Select province' : 'Select a region first'}</option>
          {provinces.map((p) => <option key={p} value={p}>{p}</option>)}
          {province && !provinces.includes(province) && <option value={province}>{province}</option>}
        </select>
      </Field>
      <Field label="City / Municipality" htmlFor={`${idPrefix}-city`} error={errors.city} required={required} quiet={quiet}>
        <select id={`${idPrefix}-city`} aria-invalid={Boolean(errors.city) || undefined} className={cls('city')} value={city} onChange={(e) => onChange({ region: reg, province, city: e.target.value })} disabled={!province}>
          <option value="">{province ? 'Select city' : 'Select a province first'}</option>
          {cities.map((c) => <option key={c} value={c}>{c}</option>)}
          {city && !cities.includes(city) && <option value={city}>{city}</option>}
        </select>
      </Field>
    </>
  );
}

/** 1–5 star rating input (radio group, keyboard accessible). */
export function StarInput({ value, onChange, name = 'rating', size = 'h-7 w-7' }) {
  const [hover, setHover] = useState(0);
  const labels = ['', 'Poor', 'Fair', 'Good', 'Very good', 'Excellent'];
  const shown = hover || value;
  return (
    <div className="flex items-center gap-3">
      <div className="flex" onMouseLeave={() => setHover(0)} role="radiogroup" aria-label="Rating">
        {[1, 2, 3, 4, 5].map((n) => (
          <label key={n} className="cursor-pointer p-0.5" onMouseEnter={() => setHover(n)}>
            <input type="radio" name={name} value={n} checked={value === n} onChange={() => onChange(n)} className="peer sr-only" aria-label={`${n} star${n > 1 ? 's' : ''}`} />
            <StarIcon className={`${size} rounded transition-colors peer-focus-visible:outline-2 peer-focus-visible:outline-primary ${n <= shown ? 'text-star' : 'text-line'}`} />
          </label>
        ))}
      </div>
      <span className="text-sm text-muted">{shown ? labels[shown] : 'Select a rating'}</span>
    </div>
  );
}

/** Image chooser → data URL with preview (used for avatars, product photos, attachments). */
export function ImagePicker({ value, onChange, onError, label = 'Choose image', round = false, className = '' }) {
  const pick = async (e) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    try {
      onChange(await readImage(file));
    } catch (err) {
      onError?.(err.message);
    }
  };
  return (
    <div className={`flex items-center gap-4 ${className}`}>
      {value ? (
        <span className={`relative shrink-0 overflow-hidden border border-line bg-subtle ${round ? 'h-20 w-20 rounded-full' : 'h-20 w-20 rounded-xl'}`}>
          <img src={value} alt="Selected" className={`h-full w-full ${round ? 'object-cover' : 'object-contain p-1'}`} />
          <button type="button" onClick={() => onChange('')} className="absolute right-1 top-1 flex h-6 w-6 items-center justify-center rounded-full bg-inverse/80 text-on-inverse" aria-label="Remove image">
            <CloseIcon className="h-3.5 w-3.5" />
          </button>
        </span>
      ) : null}
      <label className="btn btn-secondary h-10 cursor-pointer px-4 text-sm">
        {label}
        <input type="file" accept="image/jpeg,image/png,image/webp" className="sr-only" onChange={pick} />
      </label>
      <span className="text-xs text-muted">JPG, PNG or WebP · max 3 MB</span>
    </div>
  );
}
