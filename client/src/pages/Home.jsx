import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { api, ProductsAPI } from '../lib/api';
import HomeHero from '../components/HomeHero';
import CategoryGrid from '../components/CategoryGrid';
import PromoBanner from '../components/PromoBanner';
import ProductCard, { ProductCardSkeleton } from '../components/ProductCard';
import CouponSection from '../components/CouponSection';
import HowItWorks from '../components/HowItWorks';
import DeliveryInfo from '../components/DeliveryInfo';
import { ErrorState, SectionHeader } from '../components/PageHeader';
import { ShieldIcon, TruckIcon, StoreIcon, CreditCardIcon, TagIcon } from '../components/Icons';
import { BRAND_LOGOS, BrandLogo } from '../components/BrandLogos';
import { useLive } from '../lib/live';

/** 4-up product rail with skeletons while loading. */
function ProductRail({ products, error, onRetry, count = 4 }) {
  if (error) return <ErrorState message={error} onRetry={onRetry} />;
  return (
    <div className="grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-4">
      {products ? products.map((p) => <ProductCard key={p.id} product={p} />) : Array.from({ length: count }, (_, i) => <ProductCardSkeleton key={i} />)}
    </div>
  );
}

const SERVICES = [
  [ShieldIcon, 'Official warranty', 'Brand-new, genuine parts'],
  [TruckIcon, 'Same-day delivery', 'Order before 2 PM'],
  [StoreIcon, 'Free store pick-up', 'Ready in 30–60 minutes'],
  [CreditCardIcon, 'Flexible payment', 'COD, GCash, Maya, bank'],
];

/**
 * Home (JanShop layout): hero → brand tiles → shop by category → service strip → featured → promo → best sellers →
 * new arrivals → coupons → ordering steps → store info.
 * Data: GET /api/home (featured + coupons), /api/categories (counts), /api/products (best sellers, new arrivals), /api/products/1 (promo).
 */
export default function Home() {
  const [data, setData] = useState(null);
  const [all, setAll] = useState(null);
  const [counts, setCounts] = useState({});
  const [promo, setPromo] = useState(null);
  const [error, setError] = useState(null);
  const [listError, setListError] = useState(null);

  const load = () => {
    setError(null);
    setListError(null);
    api.get('/home').then(setData).catch((e) => setError(e.message));
    ProductsAPI.list({ sort: 'newest' }).then(setAll).catch((e) => setListError(e.message));
    ProductsAPI.categories().then((rows) => setCounts(Object.fromEntries(rows.map((r) => [r.name, r.count])))).catch(() => {});
    ProductsAPI.byId(1).then(setPromo).catch(() => {}); // spotlight product for the promo banner
  };
  useEffect(load, []);
  useLive(['products', 'promotions', 'reviews'], () => {
    api.get('/home').then(setData).catch(() => {});
    ProductsAPI.list({ sort: 'newest' }).then(setAll).catch(() => {});
    ProductsAPI.categories().then((rows) => setCounts(Object.fromEntries(rows.map((r) => [r.name, r.count])))).catch(() => {});
    ProductsAPI.byId(1).then(setPromo).catch(() => {});
  });

  const featured = data ? data.featured.slice(0, 4) : null; // one row – keep the home page focused
  const bestSellers = useMemo(() => (all ? all.filter((p) => p.is_best_seller).slice(0, 4) : null), [all]);
  const newArrivals = useMemo(() => (all ? [...all.filter((p) => p.is_new), ...all.filter((p) => !p.is_new)].slice(0, 4) : null), [all]);

  return (
    <>
      <div className="container-page space-y-6 pt-6">
        <HomeHero />

        {/* Brand logo tiles (JanShop "brands" row) → /products?brand=… */}
        <section aria-label="Brands we carry" className="card p-3 sm:p-4">
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-4 lg:grid-cols-8">
            {BRAND_LOGOS.slice(0, 7).map((b) => (
              <Link
                key={b.name}
                to={`/products?brand=${encodeURIComponent(b.name)}`}
                title={`Shop ${b.name}`}
                className="flex h-14 items-center justify-center rounded-md border border-line bg-surface px-3 text-fg transition-colors hover:border-primary hover:text-primary-ink"
              >
                <BrandLogo brand={b} />
              </Link>
            ))}
            <Link
              to="/products"
              aria-label="Shop all brands"
              className="flex h-14 items-center justify-center gap-2 rounded-md border border-line bg-surface px-3 text-fg transition-colors hover:border-primary hover:text-primary-ink"
            >
              <TagIcon className="h-5 w-5 shrink-0" />
              <span className="whitespace-nowrap font-display text-[15px] font-bold uppercase tracking-[0.04em]">Brands</span>
            </Link>
          </div>
        </section>
      </div>

      <div className="container-page space-y-20 pt-14">
        <CategoryGrid counts={counts} />

        {/* Service strip */}
        <ul className="-mt-8 grid grid-cols-2 gap-px overflow-hidden rounded-xl border border-line bg-line lg:grid-cols-4">
          {SERVICES.map(([Icon, title, text]) => (
            <li key={title} className="flex items-center gap-3 bg-surface px-4 py-4 sm:px-5">
              <Icon className="h-6 w-6 shrink-0 text-primary" />
              <div className="min-w-0">
                <p className="text-sm font-medium text-fg">{title}</p>
                <p className="truncate text-xs text-muted">{text}</p>
              </div>
            </li>
          ))}
        </ul>

        <section aria-labelledby="featured-title">
          <SectionHeader eyebrow="Hand-picked" title={<span id="featured-title">Featured products</span>} description="Our team's picks across processors, graphics, memory and peripherals." link={{ to: '/products', label: 'Shop all' }} />
          <ProductRail products={featured} error={error} onRetry={load} />
        </section>

        <PromoBanner product={promo} />

        {(bestSellers === null || bestSellers.length > 0) && (
          <section aria-labelledby="best-title">
            <SectionHeader eyebrow="Most popular" title={<span id="best-title">Best sellers</span>} description="The components our customers buy most." link={{ to: '/products?filter=best_seller', label: 'View best sellers' }} />
            <ProductRail products={bestSellers} error={listError} onRetry={load} />
          </section>
        )}

        <section aria-labelledby="new-title">
          <SectionHeader eyebrow="Just landed" title={<span id="new-title">New arrivals</span>} description="The latest hardware added to our catalogue." link={{ to: '/products?sort=newest', label: 'View newest' }} />
          <ProductRail products={newArrivals} error={listError} onRetry={load} />
        </section>

        {data && <CouponSection coupons={data.activeCoupons} isLoggedIn={data.isLoggedIn} />}
      </div>

      <div className="mt-20">
        <HowItWorks />
      </div>

      <div className="container-page pt-20">
        <DeliveryInfo />
      </div>
    </>
  );
}
