import { Link } from 'react-router-dom';
import { CATEGORIES } from '../config/site';
import { CategoryIcon, ArrowRight } from './Icons';
import { SectionHeader } from './PageHeader';

/** "Popular categories" tiles with live product counts from GET /api/categories. */
export default function CategoryGrid({ counts = {} }) {
  return (
    <section id="categories" className="scroll-mt-32">
      <SectionHeader eyebrow="Shop by category" title="Popular categories" description="Find the right part for your next build or upgrade." link={{ to: '/products', label: 'View all products' }} />
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4 lg:grid-cols-7">
        {CATEGORIES.map((c) => (
          <Link
            key={c.slug}
            to={`/category/${c.slug}`}
            className="group card flex flex-col p-4 transition-all duration-200 hover:-translate-y-0.5 hover:border-primary-soft-line hover:shadow-float"
          >
            <span className="flex h-12 w-12 items-center justify-center rounded-xl bg-subtle text-fg transition-colors group-hover:bg-primary-soft group-hover:text-primary-ink">
              <CategoryIcon name={c.icon} className="h-6 w-6" />
            </span>
            <p className="mt-4 font-display text-[15px] font-semibold leading-snug text-fg">{c.title}</p>
            <p className="mt-0.5 flex items-center justify-between text-[13px] text-muted">
              {counts[c.name] != null ? `${counts[c.name]} products` : 'Browse'}
              <ArrowRight className="h-4 w-4 -translate-x-1 text-primary opacity-0 transition-all group-hover:translate-x-0 group-hover:opacity-100" />
            </p>
          </Link>
        ))}
      </div>
    </section>
  );
}
