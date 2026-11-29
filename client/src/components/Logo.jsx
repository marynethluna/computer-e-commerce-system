import { Link } from 'react-router-dom';
import { site } from '../config/site';

/**
 * HEXORA TECH logo lock-up (hexagon mark + HEXORA wordmark + TECH).
 * Two artwork versions live in /public/brand:
 *   hexora-logo-light.png – midnight + blue, for light backgrounds
 *   hexora-logo-dark.png  – silver + electric blue, for dark backgrounds
 * `tone="auto"` follows the active theme; `tone="dark"` forces the silver version (always-dark areas like the footer).
 */
export default function Logo({ tone = 'auto', className = 'h-9', mark = false, linked = true }) {
  const kind = mark ? 'mark' : 'logo';
  const alt = `${site.name} home`;
  const img =
    tone === 'dark' ? (
      <img src={`/brand/hexora-${kind}-dark.png`} alt={alt} className={`w-auto ${className}`} />
    ) : (
      <>
        <img src={`/brand/hexora-${kind}-light.png`} alt={alt} className={`w-auto dark:hidden ${className}`} />
        <img src={`/brand/hexora-${kind}-dark.png`} alt={alt} className={`hidden w-auto dark:block ${className}`} />
      </>
    );
  if (!linked) return <span className="inline-flex shrink-0 items-center">{img}</span>;
  return (
    <Link to="/" className="inline-flex shrink-0 items-center rounded-md" aria-label={alt}>
      {img}
    </Link>
  );
}
