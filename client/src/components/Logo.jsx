import { Link } from 'react-router-dom';
import { site } from '../config/site';

/** Wordmark styled after Project A's logo lock-up (green leaf mark + heavy wordmark). */
export default function Logo({ inverted = false, className = '' }) {
  return (
    <Link to="/" className={`flex shrink-0 items-center gap-2.5 ${className}`} aria-label={`${site.name} home`}>
      <span className={`flex h-11 w-11 items-center justify-center rounded-2xl ${inverted ? 'bg-white' : 'bg-brand'} shadow-sm`}>
        <svg viewBox="0 0 64 64" className="h-8 w-8" aria-hidden="true">
          <path d="M18 42c0-12 9-22 25-24-1 15-10 24-23 24h-2z" fill={inverted ? '#17611f' : '#c8e6c9'} />
          <path d="M20 46c4-9 11-15 20-20" stroke={inverted ? '#0e3f14' : '#fff'} strokeWidth="3.4" strokeLinecap="round" fill="none" />
        </svg>
      </span>
      <span className="leading-none">
        <span className={`block font-display text-[22px] font-black tracking-[-0.5px] ${inverted ? 'text-white' : 'text-ink'}`}>
          Jan<span className={inverted ? 'text-mint-border' : 'text-brand'}>Shop</span>
        </span>
        <span className={`mt-1 block text-[10px] font-bold uppercase tracking-[0.18em] ${inverted ? 'text-white/60' : 'text-muted'}`}>Gaming Gear</span>
      </span>
    </Link>
  );
}
