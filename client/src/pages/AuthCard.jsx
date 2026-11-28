/** Shared shell for Project A's login/register pages (white rounded card, mint pill, heavy heading). */
export default function AuthCard({ pill, title, subtitle, children, wide = false }) {
  return (
    <div className="flex flex-1 items-center justify-center px-6 py-16">
      <div className={`w-full ${wide ? 'max-w-2xl' : 'max-w-md'} rounded-2xl border border-line-soft bg-white p-9 shadow-sm`}>
        <span className="mb-5 inline-block rounded-full bg-mint px-3 py-1 text-[11px] font-semibold tracking-wide text-brand">{pill}</span>
        <h1 className="mb-2 text-3xl font-black">{title}</h1>
        <p className="mb-8 text-sm text-muted">{subtitle}</p>
        {children}
      </div>
    </div>
  );
}

export function Alert({ type = 'error', title, message, onClose }) {
  if (!message) return null;
  const err = type === 'error';
  return (
    <div className={`mb-6 flex items-start gap-3 rounded-2xl border px-5 py-4 shadow-sm ${err ? 'border-red-200 bg-red-50 text-red-700' : 'border-mint-border bg-mint text-[#1b5e20]'}`}>
      <span className="mt-0.5 text-lg">{err ? '⚠️' : '✅'}</span>
      <div className="flex-1">
        <h3 className="font-semibold">{title || (err ? 'Something went wrong' : 'Success')}</h3>
        <p className="mt-1 text-sm">{message}</p>
      </div>
      {onClose && <button type="button" onClick={onClose} className="text-gray-400 transition hover:text-gray-700">✕</button>}
    </div>
  );
}

export const inputCls =
  'w-full rounded-xl border border-line px-4 py-3 text-sm text-ink placeholder-faint transition-colors focus:border-leaf focus:outline-none focus:ring-2 focus:ring-leaf/40';
