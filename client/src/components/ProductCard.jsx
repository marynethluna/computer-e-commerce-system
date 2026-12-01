import { Link } from 'react-router-dom';
import AddToCartButton from './AddToCartButton';
import { RatingInline } from './Rating';
import { peso, imgSrc, FALLBACK_IMG, brandOf, stockInfo, toneText, toneDot } from '../lib/format';

/**
 * Product card used by every grid.
 *  - photo well is always light (product shots are transparent PNGs or white-background JPGs; multiply blends the white away)
 *  - brand · name · rating (only when it has real reviews) · price (+ compare-at price when the product has one) · stock availability · Add to Cart
 *  - variant="detailed" (category pages) adds a short description and a "View details" link
 */
export default function ProductCard({ product: p, variant = 'compact' }) {
  const href = `/product/${p.slug || p.id}`;
  const stock = stockInfo(p.available_stock ?? p.stock);
  const ranged = p.has_variants && p.price_max > p.price_min;
  const out = stock.n <= 0;
  const compareAt = Number(p.original_price || p.compare_at_price || 0);
  const hasDiscount = compareAt > Number(p.price);
  const detailed = variant === 'detailed';

  return (
    <article className="product-card group card flex flex-col overflow-hidden">
      <Link to={href} className="relative block aspect-square overflow-hidden bg-media" tabIndex={-1} aria-hidden="true">
        <img
          src={imgSrc(p)}
          loading="lazy"
          alt=""
          onError={(e) => { e.currentTarget.onerror = null; e.currentTarget.src = FALLBACK_IMG; }}
          className={`product-image h-full w-full object-contain p-6 mix-blend-multiply ${out ? 'opacity-50 grayscale' : ''}`}
        />
        <div className="absolute left-3 top-3 flex flex-col items-start gap-1.5">
          {p.is_new && <span className="rounded-md bg-primary px-2 py-0.5 text-[11px] font-semibold text-on-primary">New</span>}
          {p.is_best_seller && <span className="rounded-md bg-midnight px-2 py-0.5 text-[11px] font-semibold text-white">Best Seller</span>}
          {hasDiscount && <span className="rounded-md bg-danger px-2 py-0.5 text-[11px] font-semibold text-white dark:text-midnight">-{Math.round((1 - p.price / compareAt) * 100)}%</span>}
        </div>
        {out && <span className="absolute inset-x-3 bottom-3 rounded-md bg-midnight/85 py-1 text-center text-[11px] font-semibold text-white">Out of stock</span>}
      </Link>

      <div className={`flex flex-1 flex-col ${detailed ? 'p-5' : 'p-4'}`}>
        <p className="text-[11px] font-semibold uppercase tracking-[0.1em] text-faint">{brandOf(p)}</p>
        <Link to={href} className="mt-1 block">
          <h3 className={`line-clamp-2 font-sans font-medium leading-snug tracking-normal text-fg transition-colors group-hover:text-primary-ink ${detailed ? 'text-[15px]' : 'text-sm'}`}>{p.name}</h3>
        </Link>
        <RatingInline average={p.rating_avg} count={p.rating_count} className="mt-1.5" />
        {detailed && p.description && <p className="mt-2 line-clamp-2 text-[13px] leading-relaxed text-muted">{p.description}</p>}

        <div className="mt-auto pt-3">
          <div className="flex items-baseline gap-2">
            <p className={`font-display font-semibold text-fg ${detailed ? 'text-xl' : 'text-lg'}`}>{ranged && <span className="mr-1 text-xs font-medium text-muted">From</span>}{peso(p.has_variants ? p.price_min : p.price)}</p>
            {hasDiscount && <p className="text-xs text-faint line-through">{peso(compareAt)}</p>}
          </div>
          <p className={`mt-1 flex items-center gap-1.5 text-xs font-medium ${toneText[stock.tone]}`}>
            <span className={`h-1.5 w-1.5 rounded-full ${toneDot[stock.tone]}`} aria-hidden="true" />
            {stock.label}
            {p.has_variants && <span className="font-normal text-muted">· {p.variants.filter((v) => v.is_active).length} options</span>}
          </p>
          <div className={`mt-3 grid gap-2 ${detailed ? 'grid-cols-2' : ''}`}>
            {detailed && <Link to={href} className="btn btn-secondary h-9 text-[13px]">View details</Link>}
            {p.has_variants && !out ? (
              // a variation must be chosen first → the product page has the picker
              <Link to={href} className="btn btn-primary h-9 w-full text-[13px]">Choose options</Link>
            ) : (
              <AddToCartButton productId={p.id} disabled={out} />
            )}
          </div>
        </div>
      </div>
    </article>
  );
}

export function ProductCardSkeleton() {
  return (
    <div className="card animate-pulse overflow-hidden" aria-hidden="true">
      <div className="aspect-square bg-subtle" />
      <div className="space-y-2.5 p-4">
        <div className="h-2.5 w-1/4 rounded bg-raised" />
        <div className="h-3.5 w-4/5 rounded bg-raised" />
        <div className="h-5 w-1/3 rounded bg-raised" />
        <div className="h-9 rounded-lg bg-raised" />
      </div>
    </div>
  );
}
