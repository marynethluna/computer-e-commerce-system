import { Link } from 'react-router-dom';
import { ArrowRight } from './Icons';

/**
 * Original HEXORA hero: dark rounded card with the gaming-desk photo (hero-gaming.jpg) filling the card,
 * a left-to-right fade so the copy stays readable, eyebrow with a rule, "Upgrade Your Setup." headline,
 * light-blue primary CTA + outlined secondary CTA. Intentionally dark in both light and dark themes.
 * Uses a min-height (not an aspect ratio) so the copy is never clipped.
 */
export default function HomeHero() {
  return (
    <section
      aria-labelledby="hero-title"
      className="relative isolate overflow-hidden rounded-2xl border border-line bg-[#0b1218] text-white dark:border-[#263442]"
    >
      <img
        src="/images/products/hero-gaming.jpg"
        alt=""
        fetchPriority="high"
        className="absolute inset-0 -z-20 h-full w-full object-cover object-[78%_center] opacity-60 sm:opacity-80 lg:opacity-100"
      />
      {/* Readability fade: solid on the left, clear over the desk setup */}
      <div aria-hidden="true" className="absolute inset-0 -z-10 bg-linear-to-r from-[#0b1218] via-[#0b1218]/85 to-transparent lg:via-[#0b1218]/70 lg:to-[#0b1218]/0" />
      <div aria-hidden="true" className="absolute inset-x-0 bottom-0 -z-10 h-24 bg-linear-to-t from-[#0b1218]/70 to-transparent" />

      <div className="flex min-h-[420px] flex-col justify-center px-6 py-14 sm:min-h-[480px] sm:px-12 lg:min-h-[560px] lg:px-[70px]">
        <p className="flex items-center gap-3 font-display text-[11px] font-semibold uppercase tracking-[0.2em] text-electric sm:text-sm">
          <span aria-hidden="true" className="h-px w-8 bg-electric sm:w-10" />
          Power your setup. Elevate your game.
        </p>
        <h1 id="hero-title" className="mt-5 max-w-[560px] font-display text-[44px] font-semibold text-white leading-[1.04] tracking-[-0.02em] sm:text-[60px] lg:text-[68px]">
          Upgrade Your
          <br />
          Setup.
        </h1>
        <p className="mt-6 max-w-[480px] text-base leading-relaxed text-silver sm:text-lg">
          Discover premium PC components, gaming peripherals, and technology essentials built for performance.
        </p>
        <div className="mt-9 flex flex-wrap gap-3">
          <Link
            to="/products"
            className="group inline-flex h-[54px] items-center gap-2.5 rounded-lg bg-electric px-7 text-[15px] font-semibold text-midnight transition-colors hover:bg-[#8fd6ff] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-electric"
          >
            Explore Products <ArrowRight className="h-4 w-4 transition-transform group-hover:translate-x-0.5" />
          </Link>
          <Link
            to="/category/gpu"
            className="inline-flex h-[54px] items-center rounded-lg border border-white/20 bg-white/[0.03] px-7 text-[15px] font-semibold text-white transition-colors hover:border-white/40 hover:bg-white/10 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-electric"
          >
            Shop Components
          </Link>
        </div>
      </div>
    </section>
  );
}
