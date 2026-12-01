import { Link } from 'react-router-dom';
import { ChevronRight, AlertIcon, ArrowRight } from './Icons';

export function Breadcrumb({ items }) {
  return (
    <nav aria-label="Breadcrumb" className="mb-5 flex min-w-0 items-center gap-1.5 text-sm text-muted">
      {items.map((it, i) => (
        <span key={i} className={`flex items-center gap-1.5 ${it.to ? 'shrink-0' : 'min-w-0'}`}>
          {it.to ? (
            <Link to={it.to} className="shrink-0 transition-colors hover:text-primary-ink">{it.label}</Link>
          ) : (
            <span aria-current="page" className="truncate font-medium text-fg">{it.label}</span>
          )}
          {i < items.length - 1 && <ChevronRight className="h-3.5 w-3.5 shrink-0 text-faint" />}
        </span>
      ))}
    </nav>
  );
}

/**
 * Standard page header used by every storefront page, so spacing and type are identical everywhere:
 * breadcrumb → eyebrow → H1 → intro text, then 32px before the page content. Optional `aside` sits on the right.
 */
export function PageIntro({ crumbs, eyebrow, title, subtitle, aside }) {
  return (
    <header className="mb-8">
      {crumbs && <Breadcrumb items={crumbs} />}
      <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div className="min-w-0">
          {eyebrow && <p className="eyebrow mb-2">{eyebrow}</p>}
          <h1 className="text-3xl font-semibold leading-tight sm:text-4xl">{title}</h1>
          {subtitle && <p className="mt-2 text-[15px] leading-relaxed text-muted text-pretty">{subtitle}</p>}
        </div>
        {aside && <div className="shrink-0">{aside}</div>}
      </div>
    </header>
  );
}

/** Section heading used across pages: optional eyebrow, title, description and a right-side link. */
export function SectionHeader({ eyebrow, title, description, link, as: H = 'h2' }) {
  return (
    <div className="mb-6 flex flex-wrap items-end justify-between gap-3">
      <div>
        {eyebrow && <p className="eyebrow mb-2">{eyebrow}</p>}
        <H className="text-2xl font-semibold sm:text-[28px]">{title}</H>
        {description && <p className="mt-1.5 text-sm text-muted sm:text-[15px]">{description}</p>}
      </div>
      {link && (
        <Link to={link.to} className="group inline-flex items-center gap-1.5 text-sm font-medium text-primary-ink hover:text-primary-hover">
          {link.label} <ArrowRight className="h-4 w-4 transition-transform group-hover:translate-x-0.5" />
        </Link>
      )}
    </div>
  );
}

export function Spinner({ label = 'Loading…' }) {
  return (
    <div role="status" className="flex items-center justify-center gap-3 py-24 text-sm font-medium text-muted">
      <span className="h-5 w-5 animate-spin rounded-full border-2 border-line border-t-primary" />
      {label}
    </div>
  );
}

export function ErrorState({ message, onRetry }) {
  return (
    <div role="alert" className="rounded-xl border border-danger-line bg-danger-soft p-8 text-center">
      <AlertIcon className="mx-auto h-8 w-8 text-danger" />
      <p className="mt-3 font-semibold text-fg">We couldn't load this content</p>
      <p className="mt-1 text-sm text-muted">{message}</p>
      {onRetry && <button onClick={onRetry} className="btn btn-secondary mt-5">Try again</button>}
    </div>
  );
}

/** Empty state: icon, title, text and an optional call to action. */
export function EmptyState({ icon: Icon, title, text, action }) {
  return (
    <div className="card flex flex-col items-center px-6 py-14 text-center">
      {Icon && (
        <span className="flex h-14 w-14 items-center justify-center rounded-full bg-subtle text-muted">
          <Icon className="h-7 w-7" />
        </span>
      )}
      <p className="mt-4 text-lg font-semibold text-fg">{title}</p>
      {text && <p className="mt-1 max-w-sm text-sm text-muted">{text}</p>}
      {action && <Link to={action.to} className="btn btn-primary mt-6">{action.label}</Link>}
    </div>
  );
}
