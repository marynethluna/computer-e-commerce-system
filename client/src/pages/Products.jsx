import { useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { ProductsAPI } from '../lib/api';
import { CATEGORIES } from '../config/site';
import ProductCard, { ProductCardSkeleton } from '../components/ProductCard';
import { SearchIcon, CategoryIcon, GridIcon } from '../components/Icons';
import { ErrorState, EmptyState, Breadcrumb } from '../components/PageHeader';
import { useSession } from '../context/SessionContext';

const SORTS = [
  ['featured', 'Featured'],
  ['price_asc', 'Price: Low - High'],
  ['price_desc', 'Price: High - Low'],
  ['newest', 'Newest'],
  ['rating', 'Top rated'],
  ['name', 'Name A-Z'],
];

/** Product listing: category filter, search, sort, stock filter, recent searches, grid (GET /api/products). */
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

  useEffect(() => setQ(search), [search]);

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

  // Brand options follow the selected category (GET /api/brands?category=)
  useEffect(() => {
    ProductsAPI.brands(category).then(setBrands).catch(() => setBrands([]));
  }, [category]);

  const update = (patch) => {
    const next = new URLSearchParams(params);
    Object.entries(patch).forEach(([k, v]) => (v ? next.set(k, v) : next.delete(k)));
    setParams(next);
  };

  const viewOptions = [{ key: '', label: 'All', icon: null }, ...CATEGORIES.map((c) => ({ key: c.name, label: c.short, icon: c.icon }))];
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
      <Breadcrumb items={[{ to: '/', label: 'Home' }, { label: 'Products' }]} />
      <div className="mb-8">
        <h1 className="text-3xl font-semibold sm:text-4xl">{heading}</h1>
        <p className="mt-2 max-w-2xl text-[15px] text-muted">{activeCat && !search ? activeCat.blurb : 'Processors, graphics cards, memory, monitors, keyboards, mice and headsets — genuine and warranty-backed.'}</p>
      </div>

      {/* Category filter */}
      <div className="scrollbar-none -mx-5 mb-5 overflow-x-auto px-5 sm:mx-0 sm:px-0">
        <div role="tablist" aria-label="Filter by category" className="flex w-max gap-2 sm:w-auto sm:flex-wrap">
          {viewOptions.map((o) => {
            const active = category.toLowerCase() === o.key.toLowerCase();
            return (
              <button
                key={o.key || 'all'}
                role="tab"
                aria-selected={active}
                onClick={() => update({ category: o.key, brand: '' })}
                className={`inline-flex h-10 items-center gap-2 whitespace-nowrap rounded-full border px-4 text-sm font-medium transition-colors ${active ? 'border-fg bg-inverse text-on-inverse' : 'border-line bg-surface text-fg hover:bg-raised'}`}
              >
                {o.icon ? <CategoryIcon name={o.icon} className="h-4 w-4" /> : <GridIcon className="h-4 w-4" />} {o.label}
              </button>
            );
          })}
        </div>
      </div>

      {/* Search, sort, stock filter */}
      <div className="mb-6 flex flex-col gap-3 rounded-xl border border-line bg-subtle p-3 sm:flex-row sm:items-center">
        <form onSubmit={(e) => { e.preventDefault(); update({ search: q.trim() }); }} className="relative flex-1" role="search">
          <SearchIcon className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-faint" />
          <input type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search within products…" aria-label="Search products" className="field h-10 pl-10" />
        </form>
        <div className="flex flex-wrap items-center gap-3">
          <label className="flex h-10 cursor-pointer items-center gap-2 rounded-[10px] border border-line bg-surface px-3.5 text-sm font-medium text-fg">
            <input type="checkbox" checked={filter === 'available'} onChange={(e) => update({ filter: e.target.checked ? 'available' : '' })} className="h-4 w-4" />
            In stock only
          </label>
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
            <button key={rs} onClick={() => update({ search: rs })} className="rounded-full border border-line bg-surface px-3 py-1 font-medium text-muted transition-colors hover:border-primary-soft-line hover:text-fg">{rs}</button>
          ))}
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
