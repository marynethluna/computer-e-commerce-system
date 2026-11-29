import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { api, ProductsAPI } from '../lib/api';
import HomeHero from '../components/HomeHero';
import CategoryGrid from '../components/CategoryGrid';
import PromoBanner from '../components/PromoBanner';
import ProductCard, { ProductCardSkeleton } from '../components/ProductCard';
import CouponSection from '../components/CouponSection';
import HowItWorks from '../components/HowItWorks';
import { ErrorState, SectionHeader } from '../components/PageHeader';
import { ShieldIcon, TruckIcon, StoreIcon, CreditCardIcon } from '../components/Icons';
import { brandOf } from '../lib/format';
import { site } from '../config/site';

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
  [StoreIcon, 'Free store pick-up', 'Ready in 1–3 hours'],
  [CreditCardIcon, 'Flexible payment', 'COD, GCash, Maya, bank'],
];

/**
 * Home: hero → service strip → featured brands → categories → featured → promo → best sellers →
 * new arrivals → coupons → ordering steps → store info.
 * Data: GET /api/home (featured + coupons), /api/categories (counts), /api/brands (brand strip), /api/products (best sellers, new arrivals), /api/products/1 (promo).
 */
export default function Home() {
  const [data, setData] = useState(null);
  const [all, setAll] = useState(null);
  const [counts, setCounts] = useState({});
  const [promo, setPromo] = useState(null);
  const [brandRows, setBrandRows] = useState(null);
  const [error, setError] = useState(null);
  const [listError, setListError] = useState(null);

  const load = () => {
    setError(null);
    setListError(null);
    api.get('/home').then(setData).catch((e) => setError(e.message));
    ProductsAPI.list({ sort: 'newest' }).then(setAll).catch((e) => setListError(e.message));
    ProductsAPI.categories().then((rows) => setCounts(Object.fromEntries(rows.map((r) => [r.name, r.count])))).catch(() => {});
    ProductsAPI.brands().then(setBrandRows).catch(() => {});
    ProductsAPI.byId(1).then(setPromo).catch(() => {}); // spotlight product for the promo banner
  };
  useEffect(load, []);

  const featured = data ? data.featured.slice(0, 8) : null;
  const bestSellers = useMemo(() => (all ? all.filter((p) => p.is_best_seller).slice(0, 4) : null), [all]);
  const newArrivals = useMemo(() => (all ? [...all.filter((p) => p.is_new), ...all.filter((p) => !p.is_new)].slice(0, 4) : null), [all]);
  const brands = useMemo(() => {
    if (brandRows?.length) return brandRows.slice(0, 12).map((b) => b.name);
    if (!all) return [];
    const tally = {}; // fallback: derive from the catalogue
    all.forEach((p) => { const b = brandOf(p); tally[b] = (tally[b] || 0) + 1; });
    return Object.entries(tally).sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0])).slice(0, 12).map(([b]) => b);
  }, [all, brandRows]);

  return (
    <>
      <div className="container-page pt-6">
        <HomeHero />

        {/* Service strip */}
        <ul className="mt-4 grid grid-cols-2 gap-px overflow-hidden rounded-xl border border-line bg-line lg:grid-cols-4">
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
      </div>

      <div className="container-page space-y-20 pt-16">
        {/* Featured brands (derived from the catalogue) */}
        {brands.length > 0 && (
          <section aria-labelledby="brands-title">
            <p id="brands-title" className="mb-5 text-center text-xs font-semibold uppercase tracking-[0.16em] text-faint">Brands we carry</p>
            <div className="grid grid-cols-3 gap-2 sm:grid-cols-4 lg:grid-cols-6">
              {brands.map((b) => (
                <Link
                  key={b}
                  to={`/products?brand=${encodeURIComponent(b)}`}
                  className="flex h-14 items-center justify-center rounded-lg border border-line-soft px-3 font-display text-[15px] font-semibold uppercase tracking-[0.06em] text-muted transition-colors hover:border-line hover:bg-subtle hover:text-fg"
                >
                  {b}
                </Link>
              ))}
            </div>
          </section>
        )}

        <CategoryGrid counts={counts} />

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

      <section className="container-page pt-16">
        <div className="grid gap-4 md:grid-cols-2">
          <div className="card p-7">
            <p className="eyebrow mb-2">About us</p>
            <h3 className="text-xl font-semibold">Why {site.name}</h3>
            <p className="mt-2 text-sm leading-relaxed text-muted">
              We carry the latest processors, graphics cards, memory, monitors, keyboards, mice and headsets — from the RTX 5090 to the Ryzen 9 9950X3D — all genuine and backed by official warranty.
            </p>
            <Link to="/about" className="mt-4 inline-flex text-sm font-medium text-primary-ink hover:text-primary-hover">Learn more about us →</Link>
          </div>
          <div className="card p-7">
            <p className="eyebrow mb-2">Delivery &amp; pick-up</p>
            <h3 className="text-xl font-semibold">Fast, flexible fulfilment</h3>
            <p className="mt-2 text-sm leading-relaxed text-muted">
              Free delivery within Nostalji Subdivision and a flat ₱50 fee elsewhere. Same-day delivery for orders before 2 PM, and store pick-up is always free.
            </p>
            <Link to="/faq" className="mt-4 inline-flex text-sm font-medium text-primary-ink hover:text-primary-hover">Read delivery FAQ →</Link>
          </div>
        </div>
      </section>
    </>
  );
}
