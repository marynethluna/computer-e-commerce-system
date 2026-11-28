import { Link } from 'react-router-dom';
import { CATEGORIES } from '../config/site';
import { CategoryIcon } from './Icons';

/** Project B "CATEGORIES" cards (legacy cards + icon font) rebuilt as Project A-style Tailwind tiles. */
export default function CategoryGrid({ counts = {} }) {
  return (
    <section id="categories" className="mt-10">
      <div className="mb-4 flex items-end justify-between">
        <div>
          <h2 className="text-2xl font-black">Shop by Category</h2>
          <p className="mt-1 text-sm text-muted">Browse our gaming components and accessories.</p>
        </div>
        <Link to="/products" className="text-sm font-bold text-brand hover:underline">View All →</Link>
      </div>
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">
        {CATEGORIES.map((c) => (
          <Link
            key={c.slug}
            to={`/category/${c.slug}`}
            className="group flex flex-col items-center rounded-xl border border-line-soft bg-white p-5 text-center transition-all duration-300 hover:-translate-y-1.5 hover:border-brand/30 hover:shadow-[0_10px_28px_rgba(27,94,32,0.12)]"
          >
            <span className="flex h-14 w-14 items-center justify-center rounded-2xl bg-mint text-brand transition-colors group-hover:bg-brand group-hover:text-white">
              <CategoryIcon name={c.icon} className="h-7 w-7" />
            </span>
            <p className="mt-3 text-sm font-black transition-colors group-hover:text-brand">{c.title}</p>
            <p className="text-[11px] text-muted">{counts[c.name] != null ? `${counts[c.name]} products` : c.name}</p>
          </Link>
        ))}
      </div>
    </section>
  );
}
