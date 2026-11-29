import { Link } from 'react-router-dom';
import { CATEGORIES } from '../config/site';
import { CategoryIcon } from './Icons';
import { SectionHeader } from './PageHeader';

/** "Shop by Category" (JanShop layout): centred tiles with icon, name and live product count (GET /api/categories). */
export default function CategoryGrid({ counts = {} }) {
  return (
    <section id="categories" className="scroll-mt-32" aria-labelledby="categories-title">
      <SectionHeader
        title={<span id="categories-title">Shop by Category</span>}
        description="Browse our PC components and gaming accessories."
        link={{ to: '/products', label: 'View All' }}
      />
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4 lg:grid-cols-7 lg:gap-4">
        {CATEGORIES.map((c) => (
          <Link
            key={c.slug}
            to={`/category/${c.slug}`}
            className="group card flex flex-col items-center justify-center px-3 py-7 text-center sm:py-8 transition-all duration-200 hover:-translate-y-0.5 hover:border-primary-soft-line hover:shadow-float"
          >
            <span className="flex h-16 w-16 items-center justify-center rounded-2xl bg-primary-soft text-primary-ink transition-colors group-hover:bg-primary group-hover:text-on-primary">
              <CategoryIcon name={c.icon} className="h-7 w-7" />
            </span>
            <p className="mt-5 font-display text-[15px] font-semibold leading-snug text-fg">{c.title}</p>
            <p className="mt-1 text-[13px] text-muted">{counts[c.name] != null ? `${counts[c.name]} products` : 'Browse'}</p>
          </Link>
        ))}
      </div>
    </section>
  );
}
