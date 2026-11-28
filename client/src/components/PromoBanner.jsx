import { Link } from 'react-router-dom';
import AddToCartButton from './AddToCartButton';
import { peso, imgSrc } from '../lib/format';

/** Project B "50% OFF – Gaming Setup Sale" promo block (Torres_Lab1.php) restyled with Project A tokens. */
export default function PromoBanner({ product }) {
  if (!product) return null;
  return (
    <section className="mt-10 overflow-hidden rounded-2xl bg-gradient-to-br from-brand via-[#145a1c] to-brand-deep text-white shadow-[0_18px_50px_rgba(23,97,31,0.25)]">
      <div className="grid items-center gap-6 p-6 sm:p-10 md:grid-cols-2">
        <div>
          <span className="inline-flex rounded-full bg-white/15 px-3 py-1 text-xs font-black tracking-wide">LIMITED-TIME DEAL</span>
          <p className="mt-3 text-5xl font-black text-[#ffd54f] sm:text-6xl">50% OFF</p>
          <h2 className="mt-1 text-2xl font-black">Gaming Setup Sale</h2>
          <p className="mt-2 max-w-md text-sm text-white/80">{product.name} – {product.description}</p>
          <p className="mt-3 text-lg font-black">{peso(product.price)}</p>
          <div className="mt-5 flex max-w-sm gap-3">
            <AddToCartButton productId={product.id} size="md" className="bg-white! text-brand! hover:bg-mint!" />
            <Link to={`/product/${product.slug || product.id}`} className="flex w-full items-center justify-center rounded-xl border border-white/30 py-2.5 text-sm font-bold hover:bg-white/10">
              View Details
            </Link>
          </div>
        </div>
        <div className="relative">
          <img src={imgSrc(product)} alt={product.name} className="mx-auto max-h-[300px] w-full rounded-xl object-contain" />
          <span className="absolute right-2 top-2 rotate-6 rounded-xl bg-red-500 px-4 py-2 text-lg font-black shadow-lg">50% OFF</span>
        </div>
      </div>
    </section>
  );
}
