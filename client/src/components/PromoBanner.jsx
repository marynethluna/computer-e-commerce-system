import { Link } from 'react-router-dom';
import AddToCartButton from './AddToCartButton';
import { peso, imgSrc, brandOf } from '../lib/format';

/**
 * Promotional banner (the store's "Gaming Setup Sale" spotlight product).
 * Midnight panel in both themes – a deliberate brand block – with the product on a light photo well.
 */
export default function PromoBanner({ product }) {
  if (!product) return null;
  const href = `/product/${product.slug || product.id}`;
  return (
    <section aria-labelledby="promo-title" className="overflow-hidden rounded-2xl border border-line bg-midnight text-white dark:bg-slate/60">
      <div className="grid items-center md:grid-cols-2">
        <div className="order-2 p-7 sm:p-10 md:order-1 lg:p-14">
          <p className="text-xs font-semibold uppercase tracking-[0.16em] text-electric">Limited-time offer</p>
          <h2 id="promo-title" className="mt-3 text-3xl font-semibold text-white sm:text-4xl">Gaming Setup Sale</h2>
          <p className="mt-1 font-display text-lg text-silver">Up to 50% off selected gear</p>
          <div className="mt-6 border-t border-white/10 pt-6">
            <p className="text-[11px] font-semibold uppercase tracking-[0.1em] text-silver/70">{brandOf(product)} · Featured deal</p>
            <p className="mt-1 text-lg font-medium text-white">{product.name}</p>
            <p className="mt-1.5 line-clamp-2 max-w-md text-sm leading-relaxed text-silver/80">{product.description}</p>
            <p className="mt-4 font-display text-2xl font-semibold text-white">{peso(product.price)}</p>
          </div>
          <div className="mt-6 grid max-w-sm grid-cols-2 gap-3">
            <AddToCartButton productId={product.id} size="md" disabled={product.stock <= 0} className="bg-electric! text-midnight! hover:bg-[#8ad4ff]!" />
            <Link to={href} className="btn h-11 border border-white/20 text-white hover:bg-white/10">View details</Link>
          </div>
        </div>
        <div className="order-1 h-full bg-media p-8 md:order-2 md:p-12">
          <img src={imgSrc(product)} alt={product.name} className="mx-auto aspect-[4/3] w-full max-w-md object-contain mix-blend-multiply" />
        </div>
      </div>
    </section>
  );
}
