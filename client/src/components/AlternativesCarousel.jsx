import { useEffect, useRef, useState } from 'react';
import ProductCard from './ProductCard';
import { ChevronLeftIcon, ChevronRightIcon } from './Icons';

/**
 * "Similar in-stock alternatives" – horizontal, scroll-snapping carousel (touch swipe, trackpad, arrow buttons,
 * keyboard via the buttons). Shown on out-of-stock product pages so shoppers have somewhere to go.
 */
export default function AlternativesCarousel({ products, title = 'Similar in-stock alternatives', subtitle }) {
  const track = useRef(null);
  const [edges, setEdges] = useState({ start: true, end: false });

  const measure = () => {
    const el = track.current;
    if (!el) return;
    setEdges({ start: el.scrollLeft <= 4, end: el.scrollLeft + el.clientWidth >= el.scrollWidth - 4 });
  };
  useEffect(() => {
    measure();
    window.addEventListener('resize', measure);
    return () => window.removeEventListener('resize', measure);
  }, [products]);

  if (!products?.length) return null;
  const page = (dir) => {
    const el = track.current;
    el?.scrollBy({ left: dir * Math.max(el.clientWidth * 0.85, 240), behavior: 'smooth' });
  };
  const arrow = 'flex h-9 w-9 items-center justify-center rounded-full border border-line bg-surface text-fg shadow-sm transition-colors hover:border-primary hover:text-primary-ink disabled:pointer-events-none disabled:opacity-30';

  return (
    <section aria-roledescription="carousel" aria-labelledby="alt-title" className="mt-12">
      <div className="mb-4 flex items-end justify-between gap-4">
        <div>
          <p className="text-xs font-semibold uppercase tracking-[0.12em] text-primary-ink">Available now</p>
          <h2 id="alt-title" className="mt-1 text-xl font-semibold sm:text-2xl">{title}</h2>
          {subtitle && <p className="mt-1 text-sm text-muted">{subtitle}</p>}
        </div>
        <div className="hidden shrink-0 gap-2 sm:flex">
          <button type="button" onClick={() => page(-1)} disabled={edges.start} className={arrow} aria-label="Previous alternatives"><ChevronLeftIcon className="h-4 w-4" /></button>
          <button type="button" onClick={() => page(1)} disabled={edges.end} className={arrow} aria-label="More alternatives"><ChevronRightIcon className="h-4 w-4" /></button>
        </div>
      </div>
      <div ref={track} onScroll={measure} className="-mx-4 flex snap-x snap-mandatory gap-3 overflow-x-auto scroll-smooth px-4 pb-3 [scrollbar-width:thin] sm:mx-0 sm:gap-4 sm:px-0">
        {products.map((p, i) => (
          <div key={p.id} role="group" aria-roledescription="slide" aria-label={`${i + 1} of ${products.length}`} className="w-[46%] shrink-0 snap-start sm:w-[31%] lg:w-[23.5%]">
            <ProductCard product={p} />
          </div>
        ))}
      </div>
    </section>
  );
}
