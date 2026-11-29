import { StarIcon } from './Icons';

/** Read-only 5-star row with fractional fill (e.g. 4.3 → four full stars + 30% of the fifth). */
export function Stars({ value = 0, className = 'h-4 w-4', label }) {
  const pct = Math.max(0, Math.min(100, (Number(value) / 5) * 100));
  return (
    <span className="relative inline-flex shrink-0" role="img" aria-label={label || `${Number(value).toFixed(1)} out of 5 stars`}>
      <span className="flex text-line" aria-hidden="true">
        {[0, 1, 2, 3, 4].map((i) => <StarIcon key={i} className={className} />)}
      </span>
      <span className="absolute inset-y-0 left-0 flex overflow-hidden text-star" style={{ width: `${pct}%` }} aria-hidden="true">
        {[0, 1, 2, 3, 4].map((i) => <StarIcon key={i} className={`${className} shrink-0`} />)}
      </span>
    </span>
  );
}

/**
 * Compact rating used on product cards and the product header: ★★★★☆ 4.3 (12).
 * Renders nothing when the product has no reviews – ratings are never faked.
 */
export function RatingInline({ average, count, size = 'sm', className = '' }) {
  if (!count) return null;
  const star = size === 'lg' ? 'h-[18px] w-[18px]' : 'h-3.5 w-3.5';
  return (
    <span className={`inline-flex items-center gap-1.5 ${size === 'lg' ? 'text-sm' : 'text-xs'} ${className}`}>
      <Stars value={average} className={star} />
      <span className="font-semibold text-fg">{Number(average).toFixed(1)}</span>
      <span className="text-muted">{size === 'lg' ? `(${count} review${count === 1 ? '' : 's'})` : `(${count})`}</span>
    </span>
  );
}
