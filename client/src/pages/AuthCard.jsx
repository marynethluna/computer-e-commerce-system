import Logo from '../components/Logo';
import { AlertIcon, CheckBadgeIcon, CloseIcon } from '../components/Icons';

/** Shared shell for the login / register pages. */
export default function AuthCard({ pill, title, subtitle, children, wide = false }) {
  return (
    <div className="flex flex-1 items-center justify-center bg-subtle px-5 py-14 sm:py-20">
      <div className={`w-full ${wide ? 'max-w-2xl' : 'max-w-md'}`}>
        <div className="mb-6 flex justify-center"><Logo className="h-9" mark linked={false} /></div>
        <div className="card p-7 shadow-card sm:p-9">
          {pill && <p className="eyebrow mb-3">{pill}</p>}
          <h1 className="text-2xl font-semibold sm:text-3xl">{title}</h1>
          <p className="mb-7 mt-2 text-sm text-muted">{subtitle}</p>
          {children}
        </div>
      </div>
    </div>
  );
}

export function Alert({ type = 'error', title, message, onClose }) {
  if (!message) return null;
  const err = type === 'error';
  return (
    <div role={err ? 'alert' : 'status'} className={`mb-6 flex items-start gap-3 rounded-xl border px-4 py-3.5 ${err ? 'border-danger-line bg-danger-soft' : 'border-primary-soft-line bg-primary-soft'}`}>
      {err ? <AlertIcon className="mt-0.5 h-5 w-5 shrink-0 text-danger" /> : <CheckBadgeIcon className="mt-0.5 h-5 w-5 shrink-0 text-primary" />}
      <div className="flex-1">
        <p className={`text-sm font-semibold ${err ? 'text-danger' : 'text-fg'}`}>{title || (err ? 'Something went wrong' : 'Success')}</p>
        <p className="mt-0.5 text-sm text-fg/80">{message}</p>
      </div>
      {onClose && (
        <button type="button" onClick={onClose} className="rounded-md p-0.5 text-faint transition-colors hover:text-fg" aria-label="Dismiss">
          <CloseIcon className="h-4 w-4" />
        </button>
      )}
    </div>
  );
}

export const inputCls = 'field h-11';
