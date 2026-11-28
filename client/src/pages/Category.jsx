import { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { ProductsAPI } from '../lib/api';
import { categoryBySlug, CATEGORIES } from '../config/site';
import HeroBanner from '../components/HeroBanner';
import ProductCard, { ProductCardSkeleton } from '../components/ProductCard';
import { Breadcrumb, ErrorState } from '../components/PageHeader';
import { CategoryIcon } from '../components/Icons';
import NotFound from './NotFound';

/**
 * Project B category pages (cpu.php, gpu.php, monitor.php, ram.php, mouse.php):
 * hero banner + "Processors"/"Graphics Cards" heading + 3-column product grid with description,
 * "View Details" and "Add to Cart" — rebuilt in Project A's Tailwind design. Data: GET /api/products/category/:cat
 */
export default function Category() {
  const { cat } = useParams();
  const meta = categoryBySlug(cat);
  const [products, setProducts] = useState(null);
  const [error, setError] = useState(null);

  useEffect(() => {
    if (!meta) return;
    setProducts(null);
    setError(null);
    ProductsAPI.byCategory(meta.name).then(setProducts).catch((e) => setError(e.message));
  }, [cat]); // eslint-disable-line react-hooks/exhaustive-deps

  if (!meta) return <NotFound />;

  return (
    <div className="mx-auto max-w-7xl px-6 py-6">
      <Breadcrumb items={[{ to: '/', label: 'Home' }, { to: '/products', label: 'Products' }, { label: meta.title }]} />
      <HeroBanner image={meta.hero} badge={`${meta.title} · Genuine & Warranty-Backed`} compact secondary={{ to: '/products', label: 'All Products' }} primary={{ to: '#grid', label: `Shop ${meta.name}` }} />

      {/* category switcher */}
      <div className="-mt-2 mb-8 flex flex-wrap gap-2">
        {CATEGORIES.map((c) => (
          <Link
            key={c.slug}
            to={`/category/${c.slug}`}
            className={`inline-flex items-center gap-1.5 rounded-full border px-4 py-2 text-sm font-bold transition-colors ${c.slug === meta.slug ? 'border-brand bg-brand text-white' : 'border-line bg-white text-ink hover:bg-mint'}`}
          >
            <CategoryIcon name={c.icon} className="h-4 w-4" /> {c.name}
          </Link>
        ))}
      </div>

      <section id="grid" className="scroll-mt-28">
        <div className="mb-6 text-center">
          <h2 className="text-3xl font-black">{meta.title}</h2>
          <p className="mt-1 text-sm text-muted">{meta.blurb}</p>
        </div>
        {error ? (
          <ErrorState message={error} />
        ) : (
          <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-3">
            {products ? products.map((p) => <ProductCard key={p.id} product={p} variant="detailed" />) : Array.from({ length: 6 }, (_, i) => <ProductCardSkeleton key={i} />)}
          </div>
        )}
        {products && products.length === 0 && <p className="py-12 text-center text-muted">No products in this category yet.</p>}
      </section>
    </div>
  );
}
