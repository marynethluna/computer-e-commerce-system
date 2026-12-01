import { useState } from 'react';
import { ProductsAPI } from '../lib/api';
import { useSession } from '../context/SessionContext';
import { BellIcon, CheckBadgeIcon } from './Icons';

/**
 * "Notify me when available" capture for an out-of-stock product. Guests can sign up too;
 * a logged-in shopper's email is prefilled. POST /api/products/:id/notify { channel, contact }
 */
export default function NotifyMeForm({ product }) {
  const { user } = useSession();
  const [channel, setChannel] = useState('email');
  const [contact, setContact] = useState({ email: user?.email || '', sms: '' });
  const [state, setState] = useState({ busy: false, done: '', error: '' });
  const what = product.name;

  const submit = async (e) => {
    e.preventDefault();
    const value = contact[channel].trim();
    if (channel === 'email' && !/^[^\s@]+@[^\s@]+\.[a-z]{2,}$/i.test(value)) return setState({ busy: false, done: '', error: 'Please enter a valid email address.' });
    if (channel === 'sms' && !/^(\+?63|0)9\d{9}$/.test(value.replace(/[\s-]/g, ''))) return setState({ busy: false, done: '', error: 'Please enter a mobile number like 09171234567.' });
    setState({ busy: true, done: '', error: '' });
    try {
      const d = await ProductsAPI.notify(product.id, { channel, contact: value });
      setState({ busy: false, done: d.message, error: '' });
    } catch (err) {
      setState({ busy: false, done: '', error: err.message });
    }
  };

  return (
    <section id="notify" aria-labelledby="notify-title" className="rounded-xl border border-line bg-subtle p-4 sm:p-5">
      <div className="flex items-start gap-3">
        <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-primary-soft text-primary-ink"><BellIcon className="h-4.5 w-4.5" /></span>
        <div className="min-w-0">
          <h2 id="notify-title" className="text-[15px] font-semibold text-fg">Notify me when available</h2>
          <p className="mt-0.5 text-sm text-muted">
            We'll send one message when <span className="font-medium text-fg">{what}</span> is back in stock.
          </p>
        </div>
      </div>

      {state.done ? (
        <p role="status" className="mt-4 flex items-start gap-2 rounded-lg border border-success/30 bg-success/10 px-3 py-2.5 text-sm text-fg">
          <CheckBadgeIcon className="mt-0.5 h-4 w-4 shrink-0 text-success" /> {state.done}
        </p>
      ) : (
        <form onSubmit={submit} noValidate className="mt-4">
          <div role="radiogroup" aria-label="How should we notify you?" className="mb-3 inline-flex rounded-lg border border-line bg-surface p-0.5 text-sm">
            {[['email', 'Email'], ['sms', 'SMS']].map(([k, label]) => (
              <button key={k} type="button" role="radio" aria-checked={channel === k} onClick={() => { setChannel(k); setState((s) => ({ ...s, error: '' })); }}
                className={`rounded-md px-3.5 py-1.5 font-medium transition-colors ${channel === k ? 'bg-primary text-on-primary' : 'text-muted hover:text-fg'}`}>
                {label}
              </button>
            ))}
          </div>
          <div className="flex flex-col gap-2 sm:flex-row">
            <label htmlFor="notify-contact" className="sr-only">{channel === 'email' ? 'Email address' : 'Mobile number'}</label>
            <input
              id="notify-contact"
              type={channel === 'email' ? 'email' : 'tel'}
              inputMode={channel === 'email' ? 'email' : 'numeric'}
              autoComplete={channel === 'email' ? 'email' : 'tel'}
              placeholder={channel === 'email' ? 'you@example.com' : '09171234567'}
              value={contact[channel]}
              onChange={(e) => setContact((c) => ({ ...c, [channel]: e.target.value }))}
              aria-invalid={Boolean(state.error)}
              aria-describedby={state.error ? 'notify-error' : 'notify-help'}
              className="field h-11 flex-1"
            />
            <button type="submit" disabled={state.busy} className="btn btn-primary h-11 px-5 text-sm">{state.busy ? 'Saving…' : 'Notify me'}</button>
          </div>
          {state.error ? (
            <p id="notify-error" role="alert" className="mt-2 text-sm text-danger">{state.error}</p>
          ) : (
            <p id="notify-help" className="mt-2 text-xs text-faint">One-time alert, no marketing. {channel === 'sms' ? 'Standard SMS from HEXORA TECH.' : ''}</p>
          )}
        </form>
      )}
    </section>
  );
}
