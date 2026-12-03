import { useEffect, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { api } from '../lib/api';
import { passwordProblem, PASSWORD_MIN } from '../lib/validators';
import AuthCard, { Alert, inputCls } from './AuthCard';
import { PasswordInput, PasswordStrength } from '../components/form/Fields';

/**
 * Forgot password – 3 steps:
 *   1. email or mobile number → POST /api/auth/forgot (6-digit code + reset link sent)
 *   2. enter the code          → POST /api/auth/reset/verify
 *   3. new password            → POST /api/auth/reset → back to Login
 * Opening the emailed link (/reset-password?token=…) jumps straight to step 3.
 */
export default function ForgotPassword() {
  const [params] = useSearchParams();
  const token = params.get('token') || '';
  const navigate = useNavigate();
  const [step, setStep] = useState(token ? 3 : 1);
  const [login, setLogin] = useState('');
  const [code, setCode] = useState('');
  const [sent, setSent] = useState(null); // { sent_to, demo_code, demo_note, at }
  const [pw, setPw] = useState({ password: '', confirm_password: '' });
  const [busy, setBusy] = useState(false);
  const [alert, setAlert] = useState(null);
  const [cooldown, setCooldown] = useState(0);

  useEffect(() => {
    if (cooldown <= 0) return undefined;
    const t = setTimeout(() => setCooldown((c) => c - 1), 1000);
    return () => clearTimeout(t);
  }, [cooldown]);

  // emailed link: make sure it is still valid before showing the password form
  useEffect(() => {
    if (!token) return;
    api.post('/auth/reset/verify', { token }).catch((e) => {
      setAlert({ type: 'error', title: 'Link expired', message: e.message });
      setStep(1);
    });
  }, [token]);

  const run = async (fn) => {
    setBusy(true);
    setAlert(null);
    try {
      await fn();
    } catch (e) {
      setAlert({ type: 'error', message: e.message });
    } finally {
      setBusy(false);
    }
  };

  const request = (e) => {
    e?.preventDefault();
    run(async () => {
      const d = await api.post('/auth/forgot', { login: login.trim() });
      setSent({ ...d, at: Date.now() });
      setCode('');
      setStep(2);
      setCooldown(60);
      setAlert({ type: 'success', title: 'Check your messages', message: d.message });
    });
  };
  const verify = (e) => {
    e.preventDefault();
    run(async () => {
      await api.post('/auth/reset/verify', { login: login.trim(), code });
      setStep(3);
    });
  };
  const reset = (e) => {
    e.preventDefault();
    if (passwordProblem(pw.password)) return setAlert({ type: 'error', message: passwordProblem(pw.password) });
    if (pw.password !== pw.confirm_password) return setAlert({ type: 'error', message: 'Passwords do not match.' });
    return run(async () => {
      const d = await api.post('/auth/reset', token ? { token, ...pw } : { login: login.trim(), code, ...pw });
      navigate('/login', { replace: true, state: { flash: { type: 'success', title: 'Password updated', message: d.message } } });
    });
  };

  const steps = ['Find account', 'Enter code', 'New password'];
  return (
    <AuthCard pill="Account recovery" title={step === 3 ? 'Choose a new password' : 'Forgot your password?'} subtitle={step === 1 ? 'Enter the email address or mobile number of your account. We’ll send you a 6-digit code to reset your password.' : step === 2 ? `Enter the 6-digit code we sent${sent?.sent_to ? ` to ${sent.sent_to}` : ''}. It expires in 15 minutes.` : `Use at least ${PASSWORD_MIN} characters. Mixing letters, numbers and symbols makes it stronger.`}>
      <ol className="mb-6 flex items-center gap-2 text-xs font-medium" aria-label="Progress">
        {steps.map((s, i) => (
          <li key={s} className={`flex flex-1 items-center gap-2 ${i + 1 <= step ? 'text-primary-ink' : 'text-faint'}`}>
            <span className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-[11px] ${i + 1 < step ? 'bg-primary text-on-primary' : i + 1 === step ? 'border-2 border-primary' : 'border border-line'}`}>{i + 1}</span>
            <span className="hidden sm:inline">{s}</span>
          </li>
        ))}
      </ol>
      <Alert {...(alert || {})} onClose={() => setAlert(null)} />

      {step === 1 && (
        <form className="space-y-5" onSubmit={request}>
          <div>
            <label htmlFor="fp-login" className="mb-1.5 block text-sm font-medium">Email or Mobile Number</label>
            <input id="fp-login" className={inputCls} placeholder="your@email.com or 09123456789" autoComplete="username" required value={login} onChange={(e) => setLogin(e.target.value)} autoFocus />
          </div>
          <button disabled={busy || !login.trim()} className="btn btn-primary h-12 w-full text-[15px]">{busy ? 'Sending…' : 'Send reset code'}</button>
        </form>
      )}

      {step === 2 && (
        <form className="space-y-5" onSubmit={verify}>
          {sent?.demo_code && (
            <div className="rounded-xl border border-dashed border-warning px-4 py-3 text-sm">
              <p className="font-semibold text-warning">Demo code: <span className="font-mono text-base tracking-[0.3em]">{sent.demo_code}</span></p>
              <p className="mt-0.5 text-xs text-muted">{sent.demo_note}</p>
            </div>
          )}
          <div>
            <label htmlFor="fp-code" className="mb-1.5 block text-sm font-medium">6-digit code</label>
            <input id="fp-code" className={`${inputCls} text-center font-mono text-xl tracking-[0.5em]`} inputMode="numeric" autoComplete="one-time-code" maxLength={6} placeholder="••••••" required value={code} onChange={(e) => setCode(e.target.value.replace(/\D/g, '').slice(0, 6))} autoFocus />
          </div>
          <button disabled={busy || code.length !== 6} className="btn btn-primary h-12 w-full text-[15px]">{busy ? 'Checking…' : 'Verify code'}</button>
          <div className="flex items-center justify-between text-sm">
            <button type="button" onClick={() => { setStep(1); setAlert(null); }} className="font-medium text-muted hover:text-fg">← Use a different account</button>
            <button type="button" onClick={request} disabled={busy || cooldown > 0} className="font-medium text-primary-ink hover:text-primary-hover disabled:text-faint">{cooldown > 0 ? `Resend in ${cooldown}s` : 'Resend code'}</button>
          </div>
        </form>
      )}

      {step === 3 && (
        <form className="space-y-5" onSubmit={reset}>
          <div>
            <label htmlFor="fp-pw" className="mb-1.5 block text-sm font-medium">New password</label>
            <PasswordInput id="fp-pw" value={pw.password} onChange={(e) => setPw({ ...pw, password: e.target.value })} placeholder="New password" autoFocus />
            <PasswordStrength value={pw.password} />
          </div>
          <div>
            <label htmlFor="fp-pw2" className="mb-1.5 block text-sm font-medium">Confirm new password</label>
            <PasswordInput id="fp-pw2" value={pw.confirm_password} onChange={(e) => setPw({ ...pw, confirm_password: e.target.value })} placeholder="Repeat the new password" invalid={pw.confirm_password && pw.confirm_password !== pw.password} />
            {pw.confirm_password && pw.confirm_password !== pw.password && <p className="mt-1 text-xs text-danger">Passwords do not match.</p>}
          </div>
          <button disabled={busy} className="btn btn-primary h-12 w-full text-[15px]">{busy ? 'Saving…' : 'Reset password'}</button>
          <p className="text-center text-xs text-muted">You’ll be signed out on all devices.</p>
        </form>
      )}

      <p className="mt-6 text-center text-sm text-muted">Remembered it? <Link to="/login" className="font-medium text-primary-ink hover:text-primary-hover">Back to log in</Link></p>
    </AuthCard>
  );
}
