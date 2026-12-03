import { useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { ProductsAPI } from '../lib/api';
import { CATEGORIES } from '../config/site';
import ProductCard, { ProductCardSkeleton } from '../components/ProductCard';
import { SearchIcon, CloseIcon } from '../components/Icons';
import { api } from '../lib/api';
import { ErrorState, EmptyState, PageIntro } from '../components/PageHeader';
import { useSession } from '../context/SessionContext';
import { useLive } from '../lib/live';

const SORTS = [
  ['featured', 'Featured'],
  ['price_asc', 'Price: Low - High'],
  ['price_desc', 'Price: High - Low'],
  ['newest', 'Newest'],
  ['rating', 'Top rated'],
  ['name', 'Name A-Z'],
];

/** Product listing: search, brand, sort, recent searches (clearable), grid (GET /api/products). Categories live in the Shop menu. */
export default function Products() {
  const [params, setParams] = useSearchParams();
  const search = params.get('search') || '';
  const category = params.get('category') || '';
  const filter = params.get('filter') || '';
  const brand = params.get('brand') || '';
  const sort = params.get('sort') || 'featured';
  const [q, setQ] = useState(search);
  const [products, setProducts] = useState(null);
  const [error, setError] = useState(null);
  const [brands, setBrands] = useState([]);
  const { recentSearches, refresh } = useSession();

  useEffect(() => {
    setQ(search);
  }, [search]);

  useEffect(() => {
    setProducts(null);
    setError(null);
    ProductsAPI.list({ search, category, brand, filter, sort })
      .then((rows) => {
        setProducts(rows);
        if (search) refresh(); // server stored the search in session.recent_searches
      })
      .catch((e) => setError(e.message));
  }, [search, category, brand, filter, sort]); // eslint-disable-line react-hooks/exhaustive-deps

  // stock / prices / new products change → refresh the grid quietly
  useLive(['products', 'promotions', 'reviews'], () => {
    ProductsAPI.list({ search, category, brand, filter, sort }).then(setProducts).catch(() => {});
  });

  // Brand options follow the selected category (GET /api/brands?category=)
  useEffect(() => {
    ProductsAPI.brands(category).then(setBrands).catch(() => setBrands([]));
  }, [category]);

  const clearRecent = async (term) => {
    await api.del(`/recent-searches${term ? `?term=${encodeURIComponent(term)}` : ''}`).catch(() => {});
    refresh();
  };

  const update = (patch) => {
    const next = new URLSearchParams(params);
    Object.entries(patch).forEach(([k, v]) => (v ? next.set(k, v) : next.delete(k)));
    setParams(next);
  };

  const activeCat = CATEGORIES.find((c) => c.name.toLowerCase() === category.toLowerCase());
  const heading = search
    ? `Results for “${search}”`
    : filter === 'best_seller'
      ? 'Best sellers'
      : brand
        ? `${brand}${activeCat ? ` ${activeCat.title.toLowerCase()}` : ' products'}`
        : activeCat ? activeCat.title : 'All products';

  return (
    <div className="container-page py-8">
      <PageIntro
        crumbs={[{ to: '/', label: 'Home' }, { label: 'Products' }]}
        eyebrow="Shop"
        title={heading}
        subtitle={activeCat && !search ? activeCat.blurb : 'Processors, graphics cards, memory, monitors, keyboards, mice and headsets — genuine and warranty-backed.'}
      />

      {/* Search, brand, sort */}
      <div className="mb-6 flex flex-col gap-3 rounded-xl border border-line bg-subtle p-3 sm:flex-row sm:items-center">
        <form onSubmit={(e) => { e.preventDefault(); update({ search: q.trim() }); }} className="relative flex-1" role="search">
          <SearchIcon className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-faint" />
          <input type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search within products…" aria-label="Search products" className="field h-10 pl-10" />
        </form>
        <div className="flex flex-wrap items-center gap-3">
          <select aria-label="Filter by brand" value={brand} onChange={(e) => update({ brand: e.target.value })} className="field h-10 w-auto! flex-1 cursor-pointer py-0! pr-8 font-medium sm:flex-none">
            <option value="">All brands</option>
            {brands.map((b) => <option key={b.name} value={b.name}>{b.name} ({b.count})</option>)}
            {brand && !brands.some((b) => b.name.toLowerCase() === brand.toLowerCase()) && <option value={brand}>{brand}</option>}
          </select>
          <select id="sort" aria-label="Sort by" value={sort} onChange={(e) => update({ sort: e.target.value === 'featured' ? '' : e.target.value })} className="field h-10 w-auto! flex-1 cursor-pointer py-0! pr-8 font-medium sm:flex-none">
            {SORTS.map(([v, l]) => <option key={v} value={v}>{l}</option>)}
          </select>
          {(search || category || brand || filter) && (
            <Link to="/products" className="text-sm font-medium text-primary-ink hover:text-primary-hover">Clear filters</Link>
          )}
        </div>
      </div>

      {recentSearches?.length > 0 && (
        <div className="mb-5 flex flex-wrap items-center gap-2 text-xs">
          <span className="font-medium text-faint">Recent searches:</span>
          {recentSearches.map((rs) => (
            <span key={rs} className="inline-flex items-center rounded-full border border-line bg-surface font-medium text-muted transition-colors hover:border-primary-soft-line">
              <button type="button" onClick={() => update({ search: rs })} className="py-1 pl-3 pr-1.5 hover:text-fg">{rs}</button>
              <button type="button" onClick={() => clearRecent(rs)} aria-label={`Remove “${rs}” from recent searches`} className="mr-1 flex h-5 w-5 items-center justify-center rounded-full text-faint hover:bg-raised hover:text-fg">
                <CloseIcon className="h-3 w-3" />
              </button>
            </span>
          ))}
          <button type="button" onClick={() => clearRecent()} className="ml-1 font-medium text-primary-ink hover:text-primary-hover hover:underline">Clear all</button>
        </div>
      )}

      {error ? (
        <ErrorState message={error} />
      ) : !products ? (
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 sm:gap-4 lg:grid-cols-4">{Array.from({ length: 8 }, (_, i) => <ProductCardSkeleton key={i} />)}</div>
      ) : products.length === 0 ? (
        <EmptyState icon={SearchIcon} title="No products found" text="Try a different search term, category or filter." action={{ to: '/products', label: 'View all products' }} />
      ) : (
        <>
          <p className="mb-4 text-sm text-muted" aria-live="polite">{products.length} product{products.length !== 1 ? 's' : ''}</p>
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 sm:gap-4 lg:grid-cols-4">
            {products.map((p) => <ProductCard key={p.id} product={p} />)}
          </div>
        </>
      )}
    </div>
  );
}
