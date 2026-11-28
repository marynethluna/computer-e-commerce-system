import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { api, ProductsAPI } from '../lib/api';
import HeroBanner from '../components/HeroBanner';
import CategoryGrid from '../components/CategoryGrid';
import PromoBanner from '../components/PromoBanner';
import ProductCard, { ProductCardSkeleton } from '../components/ProductCard';
import CouponSection from '../components/CouponSection';
import HowItWorks from '../components/HowItWorks';
import { ErrorState } from '../components/PageHeader';

/** Project A home.blade.php layout + Project B Torres_Lab1.php content (hero, brands, categories, promo, featured). */
export default function Home() {
  const [data, setData] = useState(null);
  const [counts, setCounts] = useState({});
  const [promo, setPromo] = useState(null);
  const [error, setError] = useState(null);

  const load = () => {
    setError(null);
    api.get('/home').then(setData).catch((e) => setError(e.message));
    ProductsAPI.categories().then((rows) => setCounts(Object.fromEntries(rows.map((r) => [r.name, r.count])))).catch(() => {});
    ProductsAPI.byId(1).then(setPromo).catch(() => {}); // Project B promo uses product id 1 (AOC 420Hz)
  };
  useEffect(load, []);

  return (
    <>
      <section className="mx-auto max-w-7xl px-6 py-6">
        <HeroBanner />

        <div className="flex justify-center rounded-2xl border border-line-soft bg-white px-6 py-4">
          <img src="/images/products/herobannerbrand.png" alt="Brands we carry" className="max-h-14 w-auto object-contain" />
        </div>

        <CategoryGrid counts={counts} />

        <section className="mt-10">
          <div className="mb-4 flex items-center justify-between">
            <div>
              <h2 className="text-2xl font-black">Featured Products</h2>
              <p className="mt-1 text-sm text-muted">Check out our most popular gaming components and accessories</p>
            </div>
            <Link to="/products" className="text-sm font-bold text-brand hover:underline">View All →</Link>
          </div>
          {error ? (
            <ErrorState message={error} onRetry={load} />
          ) : (
            <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-4">
              {data ? data.featured.map((p) => <ProductCard key={p.id} product={p} />) : Array.from({ length: 8 }, (_, i) => <ProductCardSkeleton key={i} />)}
            </div>
          )}
        </section>

        <PromoBanner product={promo} />

        {data && <CouponSection coupons={data.activeCoupons} isLoggedIn={data.isLoggedIn} />}
      </section>

      <HowItWorks />

      <section className="mx-auto max-w-7xl px-6 py-10">
        <div className="grid gap-6 md:grid-cols-2">
          <div className="rounded-xl border border-line-soft bg-white p-6">
            <h3 className="mb-2 text-lg font-black">🖥️ About JanShop</h3>
            <p className="mb-3 text-sm leading-relaxed text-muted">
              JanShop carries the latest monitors, graphics cards, processors, memory and mice – from the RTX 5090 to the Ryzen 9 9950X3D – all genuine and warranty-backed.
            </p>
            <Link to="/about" className="inline-flex text-sm font-bold text-brand hover:underline">Learn More →</Link>
          </div>
          <div className="rounded-xl border border-line-soft bg-white p-6">
            <h3 className="mb-2 text-lg font-black">📦 Delivery & Pick-Up</h3>
            <p className="mb-3 text-sm leading-relaxed text-muted">
              FREE delivery within Nostalji Subdivision. ₱50 fee for outside areas. Same-day delivery for orders before 2 PM. Store pick-up is always free.
            </p>
            <Link to="/products" className="inline-flex text-sm font-bold text-brand hover:underline">Shop Now →</Link>
          </div>
        </div>
      </section>
    </>
  );
}
