import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { api } from '../lib/api';
import AuthCard, { Alert, inputCls } from './AuthCard';

const FIELDS = [
  ['first_name', 'First Name', 'Juan', 'text', 1],
  ['last_name', 'Last Name', 'Dela Cruz', 'text', 1],
  ['email', 'Email', 'name@example.com', 'email', 1],
  ['phone', 'Mobile Number', '09123456789', 'tel', 1],
  ['street', 'Street Address', 'Blk 1 Lot 2, Nostalji Subd.', 'text', 2],
  ['city', 'City', 'Dasmariñas', 'text', 1],
  ['province', 'Province', 'Cavite', 'text', 1],
  ['zip', 'ZIP Code', '4114', 'text', 1],
  ['password', 'Password', 'At least 8 characters', 'password', 1],
  ['confirm_password', 'Confirm Password', 'Repeat password', 'password', 1],
];

/** Register → POST /api/auth/register. */
export default function Register() {
  const navigate = useNavigate();
  const [form, setForm] = useState(Object.fromEntries(FIELDS.map(([k]) => [k, ''])));
  const [accept, setAccept] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(null);

  const submit = async (e) => {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      const d = await api.post('/auth/register', { ...form, accept_terms: accept });
      navigate('/login', { state: { flash: { type: 'success', message: d.message } } });
    } catch (err) {
      setError(err.message);
      window.scrollTo({ top: 0, behavior: 'smooth' });
    } finally {
      setBusy(false);
    }
  };

  return (
    <AuthCard wide pill="Create account" title="Join HEXORA TECH" subtitle="Create an account for faster checkout and order tracking. Addresses inside Nostalji Subdivision get free delivery.">
      <Alert message={error} title="Registration Failed" onClose={() => setError(null)} />
      <form onSubmit={submit} className="grid gap-4 sm:grid-cols-2">
        {FIELDS.map(([k, label, ph, type, span]) => (
          <div key={k} className={span === 2 ? 'sm:col-span-2' : ''}>
            <label htmlFor={k} className="mb-1.5 block text-sm font-medium">{label}</label>
            <input id={k} type={type} className={inputCls} placeholder={ph} required value={form[k]} onChange={(e) => setForm({ ...form, [k]: e.target.value })} />
          </div>
        ))}
        <label className="flex items-start gap-2 text-sm text-muted sm:col-span-2">
          <input type="checkbox" checked={accept} onChange={(e) => setAccept(e.target.checked)} className="mt-0.5 h-4 w-4" />
          <span>I agree to the <Link to="/terms" className="font-medium text-primary-ink hover:text-primary-hover">Terms of Service</Link> and <Link to="/privacy" className="font-medium text-primary-ink hover:text-primary-hover">Privacy Policy</Link>.</span>
        </label>
        <button disabled={busy} className="btn btn-primary h-12 text-[15px] sm:col-span-2">{busy ? 'Creating account…' : 'Create Account'}</button>
        <p className="text-center text-sm text-muted sm:col-span-2">Already have an account? <Link to="/login" className="font-medium text-primary-ink hover:text-primary-hover">Login</Link></p>
      </form>
    </AuthCard>
  );
}
