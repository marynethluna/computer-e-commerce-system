import { useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { ProductsAPI } from '../lib/api';
import { CATEGORIES } from '../config/site';
import ProductCard, { ProductCardSkeleton } from '../components/ProductCard';
import { SearchIcon, CategoryIcon } from '../components/Icons';
import { ErrorState } from '../components/PageHeader';
import { useSession } from '../context/SessionContext';

const SORTS = [
  ['featured', 'Featured'],
  ['price_asc', 'Price: Low - High'],
  ['price_desc', 'Price: High - Low'],
  ['newest', 'Newest'],
  ['name', 'Name A-Z'],
];

/** Port of Project A products/index.blade.php (search, sort, "View by" filter, recent searches, grid). */
export default function Products() {
  const [params, setParams] = useSearchParams();
  const search = params.get('search') || '';
  const category = params.get('category') || '';
  const filter = params.get('filter') || '';
  const sort = params.get('sort') || 'featured';
  const [q, setQ] = useState(search);
  const [products, setProducts] = useState(null);
  const [error, setError] = useState(null);
  const { recentSearches, refresh } = useSession();

  useEffect(() => setQ(search), [search]);

  useEffect(() => {
    setProducts(null);
    setError(null);
    ProductsAPI.list({ search, category, filter, sort })
      .then((rows) => {
        setProducts(rows);
        if (search) refresh(); // server stored the search in session.recent_searches
      })
      .catch((e) => setError(e.message));
  }, [search, category, filter, sort]); // eslint-disable-line react-hooks/exhaustive-deps

  const update = (patch) => {
    const next = new URLSearchParams(params);
    Object.entries(patch).forEach(([k, v]) => (v ? next.set(k, v) : next.delete(k)));
    setParams(next);
  };

  const viewOptions = [{ key: '', label: 'All', icon: null, desc: 'Everything' }, ...CATEGORIES.map((c) => ({ key: c.name, label: c.name, icon: c.icon, desc: c.title }))];

  return (
    <div className="mx-auto max-w-7xl px-6 py-6">
      <div className="mb-5">
        <h1 className="text-2xl font-black">Gaming Gear & PC Components</h1>
        <p className="mt-1 text-sm text-muted">Monitors, graphics cards, processors, memory and mice — genuine and warranty-backed</p>
      </div>

      {/* Search and Sort Bar */}
      <div className="mb-6 flex flex-wrap items-center gap-3">
        <form onSubmit={(e) => { e.preventDefault(); update({ search: q.trim() }); }} className="min-w-[220px] max-w-md flex-1">
          <div className="relative">
            <SearchIcon className="absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-faint" />
            <input
              value={q}
              onChange={(e) => setQ(e.target.value)}
              placeholder="Search products..."
              className="w-full rounded-xl border border-line bg-white py-2.5 pl-10 pr-4 text-sm focus:outline-none focus:ring-2 focus:ring-leaf/40"
            />
          </div>
        </form>
        <select value={sort} onChange={(e) => update({ sort: e.target.value === 'featured' ? '' : e.target.value })} className="cursor-pointer rounded-xl border border-line bg-white px-4 py-2.5 text-sm font-bold text-muted">
          {SORTS.map(([v, l]) => <option key={v} value={v}>{l}</option>)}
        </select>
        <label className="flex cursor-pointer items-center gap-2 rounded-xl border border-line bg-white px-4 py-2.5 text-sm font-bold text-muted">
          <input type="checkbox" checked={filter === 'available'} onChange={(e) => update({ filter: e.target.checked ? 'available' : '' })} className="h-4 w-4 accent-brand" />
          In stock only
        </label>
        {(search || category || filter) && (
          <Link to="/products" className="whitespace-nowrap text-sm font-bold text-brand hover:underline">Clear</Link>
        )}
      </div>

      {/* View By Filter (Project A) → categories (Project B) */}
      <div className="mb-6 rounded-2xl border border-line bg-white p-3 shadow-sm">
        <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
          <div>
            <p className="text-[11px] font-black uppercase tracking-[0.16em] text-brand">View by</p>
            <p className="text-xs text-muted">Choose the product type you want to browse.</p>
          </div>
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 lg:min-w-[760px] lg:grid-cols-6">
            {viewOptions.map((o) => {
              const active = category.toLowerCase() === o.key.toLowerCase();
              return (
                <button
                  key={o.key || 'all'}
                  onClick={() => update({ category: o.key })}
                  className={`rounded-xl border px-4 py-3 text-left transition-all ${active ? 'border-brand bg-brand text-white shadow-sm' : 'border-line bg-page text-ink hover:border-brand/30 hover:bg-mint'}`}
                >
                  <span className="flex items-center gap-1.5 text-sm font-black">
                    {o.icon ? <CategoryIcon name={o.icon} className="h-4 w-4" /> : '🎮'} {o.label}
                  </span>
                  <span className={`mt-0.5 block truncate text-[11px] ${active ? 'text-white/75' : 'text-muted'}`}>{o.desc}</span>
                </button>
              );
            })}
          </div>
        </div>
      </div>

      {recentSearches?.length > 0 && (
        <div className="mb-4 flex flex-wrap items-center gap-2 text-xs">
          <span className="font-semibold text-faint">Recent:</span>
          {recentSearches.map((rs) => (
            <button key={rs} onClick={() => update({ search: rs })} className="rounded-full bg-mint px-2.5 py-1 font-semibold text-brand hover:bg-mint-border">{rs}</button>
          ))}
        </div>
      )}

      {error ? (
        <ErrorState message={error} />
      ) : !products ? (
        <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5">{Array.from({ length: 10 }, (_, i) => <ProductCardSkeleton key={i} />)}</div>
      ) : products.length === 0 ? (
        <div className="py-16 text-center">
          <p className="mb-2 text-xl font-bold">No products found</p>
          <p className="mb-4 text-muted">Try a different search term.</p>
          <Link to="/products" className="inline-flex rounded-xl bg-brand px-6 py-2.5 text-sm font-bold text-white hover:bg-brand-dark">View All Products</Link>
        </div>
      ) : (
        <>
          <p className="mb-4 text-sm text-muted">{products.length} product{products.length !== 1 ? 's' : ''} found</p>
          <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5">
            {products.map((p) => <ProductCard key={p.id} product={p} />)}
          </div>
        </>
      )}
    </div>
  );
}
