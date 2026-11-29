import { Link } from 'react-router-dom';
import { ArrowRight } from './Icons';

/**
 * HEXORA hero – follows the site theme.
 *  • Light mode: bright studio desk photo (hero-light.jpg), dark headline, brand-blue CTA.
 *  • Dark mode:  the original dark desk photo (hero-gaming.jpg), white headline, electric-blue CTA.
 * Both photos share the same composition, so the layout is identical in either theme.
 * A left-to-right fade in the matching background colour keeps the copy readable.
 * Uses a min-height (not an aspect ratio) so the copy is never clipped.
 */
export default function HomeHero() {
  return (
    <section
      aria-labelledby="hero-title"
      className="relative isolate overflow-hidden rounded-2xl border border-line bg-[#eef1f4] dark:border-[#263442] dark:bg-[#0b1218]"
    >
      <img
        src="/images/products/hero-light.jpg"
        alt=""
        fetchPriority="high"
        className="absolute inset-0 -z-20 h-full w-full object-cover object-[78%_center] opacity-70 sm:opacity-90 lg:opacity-100 dark:hidden"
      />
      <img
        src="/images/products/hero-gaming.jpg"
        alt=""
        loading="lazy"
        className="absolute inset-0 -z-20 hidden h-full w-full object-cover object-[78%_center] opacity-60 sm:opacity-80 lg:opacity-100 dark:block"
      />
      {/* Readability fade: solid on the left, clear over the desk setup */}
      <div
        aria-hidden="true"
        className="absolute inset-0 -z-10 bg-linear-to-r from-[#eef1f4] via-[#eef1f4]/85 to-transparent lg:via-[#eef1f4]/60 lg:to-[#eef1f4]/0 dark:from-[#0b1218] dark:via-[#0b1218]/85 dark:lg:via-[#0b1218]/70 dark:lg:to-[#0b1218]/0"
      />

      <div className="flex min-h-[420px] flex-col justify-center px-6 py-14 sm:min-h-[480px] sm:px-12 lg:min-h-[560px] lg:px-[70px]">
        <p className="flex items-center gap-3 font-display text-[11px] font-semibold uppercase tracking-[0.2em] text-primary-ink sm:text-sm dark:text-electric">
          <span aria-hidden="true" className="h-px w-8 bg-primary sm:w-10 dark:bg-electric" />
          Power your setup. Elevate your game.
        </p>
        <h1 id="hero-title" className="mt-5 max-w-[560px] font-display text-[44px] font-semibold leading-[1.04] tracking-[-0.02em] text-[#101820] sm:text-[60px] lg:text-[68px] dark:text-white">
          Upgrade Your
          <br />
          Setup.
        </h1>
        <p className="mt-6 max-w-[480px] text-base leading-relaxed text-[#4a5663] sm:text-lg dark:text-silver">
          Discover premium PC components, gaming peripherals, and technology essentials built for performance.
        </p>
        <div className="mt-9 flex flex-wrap gap-3">
          <Link
            to="/products"
            className="group inline-flex h-[54px] items-center gap-2.5 rounded-lg bg-primary px-7 text-[15px] font-semibold text-white transition-colors hover:bg-primary-hover focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary dark:bg-electric dark:text-midnight dark:hover:bg-[#8fd6ff] dark:focus-visible:outline-electric"
          >
            Explore Products <ArrowRight className="h-4 w-4 transition-transform group-hover:translate-x-0.5" />
          </Link>
          <Link
            to="/category/gpu"
            className="inline-flex h-[54px] items-center rounded-lg border border-[#101820]/20 bg-white/60 px-7 text-[15px] font-semibold text-[#101820] transition-colors hover:border-[#101820]/40 hover:bg-white focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary dark:border-white/20 dark:bg-white/[0.03] dark:text-white dark:hover:border-white/40 dark:hover:bg-white/10 dark:focus-visible:outline-electric"
          >
            Shop Components
          </Link>
        </div>
      </div>
    </section>
  );
}
