import { useEffect, useMemo, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { ProductsAPI } from '../lib/api';
import { categoryBySlug, CATEGORIES } from '../config/site';
import { brandOf } from '../lib/format';
import ProductCard, { ProductCardSkeleton } from '../components/ProductCard';
import { Breadcrumb, ErrorState, EmptyState } from '../components/PageHeader';
import { CategoryIcon, BoxIcon } from '../components/Icons';
import NotFound from './NotFound';
import { useLive } from '../lib/live';

/**
 * Category page (legacy cpu.php, gpu.php, monitor.php, ram.php, mouse.php URLs redirect here):
 * category header + brand shortcuts + switcher + detailed product grid. Data: GET /api/products/category/:cat
 */
export default function Category() {
  const { cat } = useParams();
  const meta = categoryBySlug(cat);
  const [products, setProducts] = useState(null);
  const [error, setError] = useState(null);

  const load = () => {
    if (!meta) return;
    setProducts(null);
    setError(null);
    ProductsAPI.byCategory(meta.name).then(setProducts).catch((e) => setError(e.message));
  };
  useEffect(load, [cat]); // eslint-disable-line react-hooks/exhaustive-deps
  useLive(['products', 'promotions', 'reviews'], () => {
    if (meta) ProductsAPI.byCategory(meta.name).then(setProducts).catch(() => {});
  });

  const brands = useMemo(() => {
    const tally = {};
    (products || []).forEach((p) => { const b = brandOf(p); if (b) tally[b] = (tally[b] || 0) + 1; });
    return Object.entries(tally).sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]));
  }, [products]);

  if (!meta) return <NotFound />;
  const inStock = products?.filter((p) => p.stock > 0).length;

  return (
    <div className="container-page py-8">
      <Breadcrumb items={[{ to: '/', label: 'Home' }, { to: '/products', label: 'Products' }, { label: meta.title }]} />

      <header className="mb-8 flex flex-col gap-6 rounded-2xl border border-line bg-subtle p-6 sm:flex-row sm:items-center sm:p-8">
        <span className="flex h-16 w-16 shrink-0 items-center justify-center rounded-2xl border border-line bg-surface text-primary">
          <CategoryIcon name={meta.icon} className="h-8 w-8" />
        </span>
        <div className="flex-1">
          <p className="eyebrow mb-1.5">Category</p>
          <h1 className="text-3xl font-semibold sm:text-4xl">{meta.title}</h1>
          <p className="mt-2 text-[15px] text-muted text-pretty">{meta.blurb}</p>
        </div>
        {products && (
          <dl className="flex gap-6 sm:flex-col sm:gap-2 sm:text-right">
            <div><dt className="text-xs text-muted">Products</dt><dd className="font-display text-xl font-semibold">{products.length}</dd></div>
            <div><dt className="text-xs text-muted">In stock</dt><dd className="font-display text-xl font-semibold">{inStock}</dd></div>
          </dl>
        )}
      </header>

      {/* Brands in this category → filtered listing */}
      {brands.length > 1 && (
        <div className="-mt-3 mb-6 flex flex-wrap items-center gap-2 text-sm">
          <span className="mr-1 font-medium text-muted">Shop by brand:</span>
          {brands.map(([b, n]) => (
            <Link key={b} to={`/products?category=${encodeURIComponent(meta.name)}&brand=${encodeURIComponent(b)}`} className="rounded-md border border-line bg-surface px-2.5 py-1 font-medium text-fg transition-colors hover:border-primary-soft-line hover:text-primary-ink">
              {b} <span className="text-faint">{n}</span>
            </Link>
          ))}
        </div>
      )}

      {/* Category switcher */}
      <nav aria-label="Categories" className="scrollbar-none -mx-5 mb-8 overflow-x-auto px-5 sm:mx-0 sm:px-0">
        <div className="flex w-max gap-2 sm:w-auto sm:flex-wrap">
          {CATEGORIES.map((c) => {
            const active = c.slug === meta.slug;
            return (
              <Link
                key={c.slug}
                to={`/category/${c.slug}`}
                aria-current={active ? 'page' : undefined}
                className={`inline-flex h-10 items-center gap-2 whitespace-nowrap rounded-full border px-4 text-sm font-medium transition-colors ${active ? 'border-fg bg-inverse text-on-inverse' : 'border-line bg-surface text-fg hover:bg-raised'}`}
              >
                <CategoryIcon name={c.icon} className="h-4 w-4" /> {c.short}
              </Link>
            );
          })}
        </div>
      </nav>

      <section id="grid" className="scroll-mt-32" aria-label={`${meta.title} products`}>
        {error ? (
          <ErrorState message={error} onRetry={load} />
        ) : products && products.length === 0 ? (
          <EmptyState icon={BoxIcon} title="No products in this category yet" text="New stock is on the way. Browse the rest of the catalogue in the meantime." action={{ to: '/products', label: 'View all products' }} />
        ) : (
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {products ? products.map((p) => <ProductCard key={p.id} product={p} variant="detailed" />) : Array.from({ length: 6 }, (_, i) => <ProductCardSkeleton key={i} />)}
          </div>
        )}
      </section>
    </div>
  );
}
