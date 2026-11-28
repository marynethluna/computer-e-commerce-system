import { Link } from 'react-router-dom';

export function Breadcrumb({ items }) {
  return (
    <nav className="mb-5 flex items-center gap-2 text-sm text-muted">
      {items.map((it, i) => (
        <span key={i} className="flex items-center gap-2">
          {it.to ? <Link to={it.to} className="font-semibold hover:text-brand">{it.label}</Link> : <span className="truncate font-bold text-ink">{it.label}</span>}
          {i < items.length - 1 && <span>/</span>}
        </span>
      ))}
    </nav>
  );
}

export function Spinner({ label = 'Loading...' }) {
  return (
    <div className="flex items-center justify-center gap-3 py-16 text-sm font-bold text-muted">
      <span className="h-5 w-5 animate-spin rounded-full border-2 border-mint-border border-t-brand" />
      {label}
    </div>
  );
}

export function ErrorState({ message, onRetry }) {
  return (
    <div className="rounded-xl border border-red-200 bg-red-50 p-8 text-center">
      <p className="font-bold text-red-700">Couldn't load data</p>
      <p className="mt-1 text-sm text-red-600/80">{message}</p>
      {onRetry && <button onClick={onRetry} className="mt-4 rounded-xl bg-brand px-5 py-2 text-sm font-bold text-white">Try again</button>}
    </div>
  );
}
