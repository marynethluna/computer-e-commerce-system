import { useState } from 'react';
import { Link, useLocation, useNavigate, useSearchParams } from 'react-router-dom';
import { api } from '../lib/api';
import { setTabRole } from '../lib/tabRole';
import { useSession } from '../context/SessionContext';
import AuthCard, { Alert, inputCls } from './AuthCard';
import { EyeIcon, EyeOffIcon } from '../components/Icons';

/** Login → POST /api/auth/login (session login + guest-cart merge). */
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
      setTabRole('customer');
      await refresh();
      const next = params.get('next');
      navigate(next && next.startsWith('/') && !next.startsWith('//') ? next : d.redirect || '/products', { replace: true, state: { flash: { type: 'success', message: `Welcome back, ${d.user.first_name}!` } } });
    } catch (err) {
      setAlert({ type: 'error', message: err.message, title: 'Login Failed' });
    } finally {
      setBusy(false);
    }
  };

  return (
    <AuthCard pill="Sign in" title="Welcome back" subtitle="Log in to HEXORA TECH to check out, track your orders and claim coupons.">
      <Alert {...(alert || {})} onClose={() => setAlert(null)} />
      <form className="space-y-5" onSubmit={submit}>
        <div>
          <label htmlFor="login" className="mb-1.5 block text-sm font-medium">Email or Mobile Number</label>
          <input id="login" className={inputCls} placeholder="your@email.com or 09123456789" required value={form.login} onChange={(e) => setForm({ ...form, login: e.target.value })} />
        </div>
        <div>
          <label htmlFor="password" className="mb-1.5 block text-sm font-medium">Password</label>
          <div className="relative">
            <input id="password" type={show ? 'text' : 'password'} className={`${inputCls} pr-11`} placeholder="••••••••••••" required value={form.password} onChange={(e) => setForm({ ...form, password: e.target.value })} />
            <button type="button" onClick={() => setShow((s) => !s)} className="absolute right-3 top-1/2 -translate-y-1/2 rounded-md p-1 text-faint transition-colors hover:text-fg" aria-label={show ? 'Hide password' : 'Show password'}>
              {show ? <EyeOffIcon className="h-4 w-4" /> : <EyeIcon className="h-4 w-4" />}
            </button>
          </div>
        </div>
        <button disabled={busy} className="btn btn-primary h-12 w-full text-[15px]">{busy ? 'Signing in…' : 'Log in'}</button>
        <div className="flex items-center justify-between pt-1">
          <Link to="/forgot-password" className="text-sm font-medium text-primary-ink hover:text-primary-hover">Forgot password?</Link>
          <Link to="/register" className="text-sm font-medium text-primary-ink hover:text-primary-hover">Create account →</Link>
        </div>
      </form>
    </AuthCard>
  );
}
