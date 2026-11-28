import { useState } from 'react';
import { Link, useLocation, useNavigate, useSearchParams } from 'react-router-dom';
import { api } from '../lib/api';
import { useSession } from '../context/SessionContext';
import AuthCard, { Alert, inputCls } from './AuthCard';
import { EyeIcon, EyeOffIcon } from '../components/Icons';

/** Port of Project A auth/login.blade.php → POST /api/auth/login (session login + guest-cart merge). */
export default function Login() {
  const [params] = useSearchParams();
  const location = useLocation();
  const navigate = useNavigate();
  const { refresh } = useSession();
  const [form, setForm] = useState({ login: '', password: '' });
  const [show, setShow] = useState(false);
  const [busy, setBusy] = useState(false);
  const [alert, setAlert] = useState(location.state?.flash ?? null);

  const submit = async (e) => {
    e.preventDefault();
    setBusy(true);
    setAlert(null);
    try {
      const d = await api.post('/auth/login', { ...form, redirect: params.get('redirect') || undefined });
      await refresh();
      navigate(d.redirect || '/products', { replace: true, state: { flash: { type: 'success', message: `Welcome back, ${d.user.first_name}!` } } });
    } catch (err) {
      setAlert({ type: 'error', message: err.message, title: 'Login Failed' });
    } finally {
      setBusy(false);
    }
  };

  return (
    <AuthCard pill="LOGIN" title="Welcome to JanShop 🎮" subtitle="Sign in to check out, track your orders and claim coupons.">
      <Alert {...(alert || {})} onClose={() => setAlert(null)} />
      <form className="space-y-5" onSubmit={submit}>
        <div>
          <label htmlFor="login" className="mb-2 block text-sm font-bold">Email or Mobile Number</label>
          <input id="login" className={inputCls} placeholder="your@email.com or 09123456789" required value={form.login} onChange={(e) => setForm({ ...form, login: e.target.value })} />
        </div>
        <div>
          <label htmlFor="password" className="mb-2 block text-sm font-bold">Password</label>
          <div className="relative">
            <input id="password" type={show ? 'text' : 'password'} className={`${inputCls} pr-11`} placeholder="••••••••••••" required value={form.password} onChange={(e) => setForm({ ...form, password: e.target.value })} />
            <button type="button" onClick={() => setShow((s) => !s)} className="absolute right-3.5 top-1/2 -translate-y-1/2 text-faint transition-colors hover:text-muted" aria-label={show ? 'Hide password' : 'Show password'}>
              {show ? <EyeOffIcon className="h-4 w-4" /> : <EyeIcon className="h-4 w-4" />}
            </button>
          </div>
        </div>
        <button disabled={busy} className="w-full rounded-xl bg-brand py-3.5 text-sm font-black text-white transition-colors hover:bg-brand-dark disabled:opacity-60">{busy ? 'Signing in…' : 'Login'}</button>
        <div className="flex items-center justify-between pt-1">
          <Link to="/contact" className="text-sm font-semibold text-brand hover:text-brand-dark">Forgot password?</Link>
          <Link to="/register" className="text-sm font-semibold text-brand hover:text-brand-dark">Create account →</Link>
        </div>
      </form>
    </AuthCard>
  );
}
