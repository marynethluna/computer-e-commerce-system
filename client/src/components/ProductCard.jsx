import { Link } from 'react-router-dom';
import AddToCartButton from './AddToCartButton';
import { peso, imgSrc, FALLBACK_IMG } from '../lib/format';

/**
 * Project A product card (home/products grid) rendering Project B product data.
 * variant="detailed" adds Project B's description + "View Details" button (cpu.php/gpu.php cards).
 */
export default function ProductCard({ product: p, variant = 'compact' }) {
  const href = `/product/${p.slug || p.id}`;
  const out = p.stock <= 0;
  const limited = p.stock > 0 && p.stock <= 5;

  return (
    <article className="product-card flex flex-col overflow-hidden rounded-xl border border-line-soft bg-white">
      <Link to={href} className={`relative block overflow-hidden bg-white ${variant === 'detailed' ? 'aspect-[4/3]' : 'aspect-square'}`}>
        <img
          src={imgSrc(p)}
          loading="lazy"
          alt={p.name}
          onError={(e) => { e.currentTarget.onerror = null; e.currentTarget.src = FALLBACK_IMG; }}
          className="product-image h-full w-full object-contain p-4"
        />
        {p.is_new ? (
          <b className="absolute left-2 top-2 rounded-md bg-brand px-2 py-1 text-[10px] font-black text-white shadow-sm">New</b>
        ) : p.is_best_seller ? (
          <b className="absolute left-2 top-2 rounded-md bg-gold px-2 py-1 text-[10px] font-black text-white shadow-sm">🏆 Best</b>
        ) : null}
        <span className="absolute right-2 top-2 rounded-full bg-mint px-2 py-0.5 text-[10px] font-black text-brand">{p.category}</span>
        {out ? (
          <span className="absolute bottom-2 right-2 rounded bg-gray-700/85 px-2 py-1 text-[10px] font-black text-white">Out of Stock</span>
        ) : limited ? (
          <span className="absolute bottom-2 right-2 rounded bg-red-500/85 px-2 py-1 text-[10px] font-black text-white">Limited</span>
        ) : null}
      </Link>
      <div className={`flex flex-1 flex-col ${variant === 'detailed' ? 'p-4' : 'p-3'}`}>
        <Link to={href} className="block">
          <p className={`font-bold transition-colors hover:text-brand ${variant === 'detailed' ? 'text-[15px]' : 'line-clamp-1 text-sm'}`}>{p.name}</p>
        </Link>
        {variant === 'detailed' ? (
          <p className="mt-1 line-clamp-3 text-xs leading-relaxed text-muted">{p.description}</p>
        ) : (
          <p className="truncate text-xs text-muted">{p.stock > 0 ? `${p.stock} in stock` : 'Currently unavailable'}</p>
        )}
        <div className="mt-auto">
          <div className="mt-2 flex items-center justify-between">
            <p className={`font-black text-brand ${variant === 'detailed' ? 'text-lg' : ''}`}>{peso(p.price)}</p>
            {variant === 'detailed' && <span className="text-[11px] font-semibold text-muted">{p.stock} in stock</span>}
          </div>
          {variant === 'detailed' && (
            <Link to={href} className="mt-2 flex w-full items-center justify-center gap-1.5 rounded-lg border border-line py-1.5 text-xs font-bold text-ink transition-colors hover:bg-mint">
              View Details
            </Link>
          )}
          <AddToCartButton productId={p.id} disabled={out} />
        </div>
      </div>
    </article>
  );
}

export function ProductCardSkeleton() {
  return (
    <div className="animate-pulse overflow-hidden rounded-xl border border-line-soft bg-white">
      <div className="aspect-square bg-page" />
      <div className="space-y-2 p-3">
        <div className="h-3 w-3/4 rounded bg-page" />
        <div className="h-3 w-1/3 rounded bg-page" />
        <div className="h-7 rounded-lg bg-page" />
      </div>
    </div>
  );
}
