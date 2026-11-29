import { Link } from 'react-router-dom';
import { ArrowRight } from './Icons';
import { site } from '../config/site';

/**
 * Home hero. One component, two photographs:
 *   light theme → /images/products/hero-light.jpg  (white desk)
 *   dark theme  → /images/products/hero-gaming.jpg (midnight desk)
 * Copy sits on the empty left side of the photo; on phones it moves below the products over a soft fade.
 */
export default function HomeHero() {
  return (
    <section aria-labelledby="hero-title" className="relative isolate overflow-hidden rounded-2xl border border-line bg-[#e4e7ee] dark:bg-[#06090e]">
      <div className="relative min-h-[560px] sm:min-h-[460px] lg:aspect-[1584/672] lg:min-h-0">
        <img
          src="/images/products/hero-light.jpg"
          alt=""
          fetchPriority="high"
          className="absolute inset-0 -z-20 h-full w-full object-cover object-[80%_20%] sm:object-[72%_center] lg:object-center dark:hidden"
        />
        <img
          src="/images/products/hero-gaming.jpg"
          alt=""
          className="absolute inset-0 -z-20 hidden h-full w-full object-cover object-[80%_20%] sm:object-[72%_center] lg:object-center dark:block"
        />
        {/* Readability fades (only where the photo sits behind the copy) */}
        <div className="absolute inset-0 -z-10 bg-gradient-to-t from-[#e4e7ee] from-35% via-[#e4e7ee]/80 via-55% to-transparent sm:hidden dark:from-[#06090e] dark:via-[#06090e]/85" />
        <div className="absolute inset-0 -z-10 hidden bg-gradient-to-r from-[#e4e7ee] from-30% via-[#e4e7ee]/70 via-50% to-transparent to-75% sm:block lg:hidden dark:from-[#06090e] dark:via-[#06090e]/70" />

        <div className="flex h-full min-h-[inherit] flex-col justify-end px-6 pb-8 pt-56 sm:justify-center sm:px-10 sm:py-12 lg:absolute lg:inset-0 lg:px-14">
          <div className="max-w-[520px]">
            <p className="flex items-center gap-3 text-xs font-semibold uppercase tracking-[0.16em] text-primary-ink">
              <span className="h-px w-8 bg-primary" aria-hidden="true" />
              {site.tagline}
            </p>
            <h1 id="hero-title" className="mt-4 text-[40px] font-semibold leading-[1.05] tracking-[-0.03em] text-fg sm:text-5xl lg:text-[56px]">
              Upgrade Your Setup.
            </h1>
            <p className="mt-4 max-w-[440px] text-base leading-relaxed text-muted sm:text-[17px]">
              Discover premium PC components, gaming peripherals, and technology essentials built for performance.
            </p>
            <div className="mt-7 flex flex-wrap gap-3">
              <Link to="/products" className="btn btn-primary h-12 px-6 text-[15px]">
                Explore Products <ArrowRight className="h-4 w-4" />
              </Link>
              {/* plain anchor so the browser scrolls to the category section on this page */}
              <a href="#categories" className="btn h-12 border border-fg/15 bg-canvas/80 px-6 text-[15px] text-fg hover:bg-canvas">
                Shop Components
              </a>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
