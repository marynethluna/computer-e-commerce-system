import { useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { ProductsAPI, CartAPI } from '../lib/api';
import { useSession } from '../context/SessionContext';
import { useToast } from '../context/ToastContext';
import { peso, imgSrc, FALLBACK_IMG, brandOf, stockInfo, toneText, toneDot, restockDay } from '../lib/format';
import { Breadcrumb, Spinner, SectionHeader } from '../components/PageHeader';
import { CartIcon, BoltIcon, ShieldIcon, CheckBadgeIcon, TruckIcon, StoreIcon, MinusIcon, PlusIcon } from '../components/Icons';
import AddToCartButton from '../components/AddToCartButton';
import ProductCard from '../components/ProductCard';
import NotifyMeForm from '../components/NotifyMeForm';
import AlternativesCarousel from '../components/AlternativesCarousel';
import ProductReviews from '../components/ProductReviews';
import DeliveryPromise, { useNow, countdown } from '../components/DeliveryPromise';
import { msUntilCutoff } from '../lib/deliveryEta';
import { RatingInline } from '../components/Rating';
import NotFound from './NotFound';
import { categoryBySlug } from '../config/site';
import { useLive } from '../lib/live';

const ASSURANCES = [
  [ShieldIcon, 'Official warranty', 'Covered by the manufacturer'],
  [CheckBadgeIcon, '100% authentic', 'Brand-new, sealed parts'],
  [TruckIcon, 'Same-day delivery', 'For orders before 2 PM'], // subtitle becomes a live countdown (see below)
  [StoreIcon, 'Free store pick-up', 'Ready in 30–60 minutes'],
];

/** Product details (GET /api/products/:id): gallery, specs, price, stock, quantity, Add to Cart / Buy Now, reviews, related products. */
export default function ProductDetail() {
  const { slug } = useParams();
  const navigate = useNavigate();
  const { isLoggedIn, setCartCount } = useSession();
  const { showToast } = useToast();
  const [product, setProduct] = useState(undefined);
  const [qty, setQty] = useState(1);
  const [buying, setBuying] = useState(false);
  const now = useNow(30_000);

  useEffect(() => {
    setProduct(undefined);
    setQty(1);
    ProductsAPI.byId(slug)
      .then((p) => {
        // discontinued → closest replacement / parent category; renamed → current URL (the server sends a real
        // 301 for direct page loads; this covers in-app navigation). replace = the old URL leaves the history.
        if (p?.redirect?.url) {
          const flash = p.discontinued
            ? { type: 'info', message: p.redirect.type === 'product' ? `${p.discontinued.name} has been discontinued. Here is its closest replacement.` : `${p.discontinued.name} has been discontinued. Browse similar products below.` }
            : undefined;
          navigate(p.redirect.url, { replace: true, state: flash ? { flash } : undefined });
          return;
        }
        setProduct(p);
      })
      .catch(() => setProduct(null));
  }, [slug]); // eslint-disable-line react-hooks/exhaustive-deps
  // stock, price, sale or rating changed (e.g. someone bought the last units) → update quietly
  useLive(['products', 'promotions', 'reviews'], () => {
    ProductsAPI.byId(slug)
      .then((p) => !p?.redirect && setProduct(p))
      .catch(() => {});
  });

  if (product === undefined) return <Spinner label="Loading product…" />;
  if (product === null) return <NotFound />;

  const stock = stockInfo(product.stock);
  const available = stock.n;
  const price = product.price;
  const productOut = !(product.in_stock ?? product.stock > 0);
  const restock = productOut ? product.restock_date : null;
  const cat = categoryBySlug(product.category);
  // Manufacturer spec sheet (product.specs) framed by brand and warranty; a "Warranty" row in the sheet wins.
  const sheet = (product.specs || []).filter((s) => s?.label && s?.value).map((s) => [s.label, s.value]);
  const specs = [
    ['Brand', brandOf(product)],
    ...(sheet.length ? [] : [['Category', cat?.title || product.category]]),
    ...sheet,
    ...(sheet.some(([k]) => k.toLowerCase() === 'warranty') ? [] : [['Warranty', 'Official manufacturer warranty']]),
  ];

  /** Buy Now → POST /cart/add {redirect:'checkout'} → session.selected_cart = [id] → /checkout */
  const buyNow = async () => {
    if (!isLoggedIn) return navigate('/login');
    setBuying(true);
    try {
      const d = await CartAPI.add(product.id, qty, 'checkout');
      setCartCount(d.count);
      navigate(d.redirect || '/checkout');
    } catch (e) {
      showToast(e.message, false);
    } finally {
      setBuying(false);
    }
  };

  return (
    <div className="container-page py-8">
      <Breadcrumb items={[{ to: '/', label: 'Home' }, { to: '/products', label: 'Products' }, ...(cat ? [{ to: `/category/${cat.slug}`, label: cat.title }] : []), { label: product.name }]} />

      <div className="grid grid-cols-1 gap-8 lg:grid-cols-2 lg:gap-14">
        {/* Image */}
        <div className="self-start lg:sticky lg:top-36">
          <div className="relative aspect-square overflow-hidden rounded-2xl border border-line bg-media">
            <img src={imgSrc(product)} alt={product.name} onError={(e) => { e.currentTarget.src = FALLBACK_IMG; }} className="h-full w-full object-contain p-10 mix-blend-multiply sm:p-14" />
            <div className="absolute left-4 top-4 flex gap-2">
              {product.is_new && <span className="rounded-md bg-primary px-2.5 py-1 text-xs font-semibold text-on-primary">New</span>}
              {product.is_best_seller && <span className="rounded-md bg-midnight px-2.5 py-1 text-xs font-semibold text-white">Best Seller</span>}
            </div>
            {productOut && <span className="absolute bottom-4 left-4 rounded-md bg-midnight/85 px-2.5 py-1 text-xs font-semibold text-white">Out of stock</span>}
          </div>
        </div>

        {/* Info */}
        <div>
          <Link to={`/products?brand=${encodeURIComponent(brandOf(product))}`} className="text-xs font-semibold uppercase tracking-[0.12em] text-primary-ink hover:text-primary-hover">{brandOf(product)}</Link>
          <h1 className="mt-2 text-3xl font-semibold leading-tight sm:text-4xl">{product.name}</h1>
          <a href="#reviews" className="mt-3 inline-flex text-sm hover:underline">
            {product.rating_count > 0 ? <RatingInline average={product.rating_avg} count={product.rating_count} size="lg" /> : <span className="text-muted">No reviews yet</span>}
          </a>
          <p className={`mt-3 flex items-center gap-2 text-sm font-medium ${toneText[stock.tone]}`}>
            <span className={`h-2 w-2 rounded-full ${toneDot[stock.tone]}`} aria-hidden="true" />
            {available > 5 ? 'In stock' : stock.label}
            <span className="font-normal text-muted">
              · {available > 0 ? `${available} units available` : restock ? `Expected back ${restockDay(restock)}` : 'Restock date to be announced'}
            </span>
          </p>

          <div className="mt-6 border-y border-line py-6">
            <p className="font-display text-4xl font-semibold tracking-tight text-fg">
              {peso(price)}
            </p>
            <p className="mt-1.5 text-sm text-muted">VAT inclusive</p>
          </div>

          {product.description && (
            <div className="mt-6">
              <h2 className="text-sm font-semibold uppercase tracking-[0.1em] text-faint">Overview</h2>
              <p className="mt-2 text-[15px] leading-relaxed text-muted">{product.description}</p>
            </div>
          )}

          <div className="mt-7">
            {productOut ? (
              <div className="space-y-4">
                <div className="flex flex-wrap items-center gap-3">
                  <button type="button" disabled aria-disabled="true" className="btn h-12 flex-1 cursor-not-allowed border border-line bg-raised text-[15px] text-muted opacity-100!">
                    Out of Stock
                  </button>
                  {restock && (
                    <p className="text-sm text-muted">
                      Expected restock: <span className="font-semibold text-fg">{restockDay(restock)}</span>
                    </p>
                  )}
                </div>
                <NotifyMeForm product={product} />
                {product.alternatives?.length > 0 && (
                  <a href="#alt-title" className="inline-flex text-sm font-medium text-primary-ink hover:text-primary-hover">See {product.alternatives.length} similar in-stock alternative{product.alternatives.length === 1 ? '' : 's'} ↓</a>
                )}
              </div>
            ) : (
              <>
                <div className="mb-4 flex items-center gap-4">
                  <span className="text-sm font-medium text-fg">Quantity</span>
                  <div className="flex h-11 items-center rounded-[10px] border border-line bg-surface">
                    <button type="button" onClick={() => setQty((q) => Math.max(1, q - 1))} disabled={qty <= 1} className="flex h-full w-11 items-center justify-center text-muted transition-colors hover:text-fg disabled:opacity-40" aria-label="Decrease quantity">
                      <MinusIcon className="h-4 w-4" />
                    </button>
                    <span className="flex h-full w-12 items-center justify-center border-x border-line text-sm font-semibold" aria-live="polite">{qty}</span>
                    <button type="button" onClick={() => setQty((q) => Math.min(available, q + 1))} disabled={qty >= available} className="flex h-full w-11 items-center justify-center text-muted transition-colors hover:text-fg disabled:opacity-40" aria-label="Increase quantity">
                      <PlusIcon className="h-4 w-4" />
                    </button>
                  </div>
                  <span className="text-xs text-muted">Max {available}</span>
                </div>
                <div className="grid gap-3 sm:grid-cols-2">
                  <AddToCartButton productId={product.id} qty={qty} size="lg">
                    <CartIcon className="h-5 w-5" /> Add to Cart
                  </AddToCartButton>
                  <button onClick={buyNow} disabled={buying} className="btn btn-inverse h-12 text-[15px]">
                    <BoltIcon className="h-5 w-5" /> {buying ? 'Please wait…' : 'Buy Now'}
                  </button>
                </div>
              </>
            )}
            {!productOut && <DeliveryPromise />}
          </div>

          <ul className="mt-6 grid grid-cols-2 gap-3">
            {ASSURANCES.map(([Icon, t, s]) => [Icon, t, t === 'Same-day delivery' && !productOut ? (msUntilCutoff(now) ? `Order within ${countdown(msUntilCutoff(now))}` : 'Today’s cut-off passed · arrives tomorrow') : s]).map(([Icon, t, s]) => (
              <li key={t} className="flex items-start gap-3 rounded-xl border border-line p-3.5">
                <Icon className="mt-0.5 h-5 w-5 shrink-0 text-primary" />
                <div>
                  <p className="text-sm font-medium text-fg">{t}</p>
                  <p className="text-xs text-muted">{s}</p>
                </div>
              </li>
            ))}
          </ul>

          <div className="mt-8">
            <h2 className="mb-3 text-lg font-semibold">Specifications</h2>
            <dl className="overflow-hidden rounded-xl border border-line">
              {specs.map(([k, v], i) => (
                <div key={`${k}-${i}`} className={`grid grid-cols-[minmax(0,2fr)_minmax(0,3fr)] gap-4 px-4 py-3 text-sm ${i % 2 ? 'bg-surface' : 'bg-subtle'}`}>
                  <dt className="text-muted">{k}</dt>
                  <dd className="min-w-0 break-words font-medium text-fg">{v}</dd>
                </div>
              ))}
            </dl>
          </div>

          <Link to={cat ? `/category/${cat.slug}` : '/products'} className="mt-6 inline-flex text-sm font-medium text-primary-ink hover:text-primary-hover">
            ← Back to {cat ? cat.title : 'products'}
          </Link>
        </div>
      </div>

      {productOut && <AlternativesCarousel products={product.alternatives} subtitle={`${product.name} is out of stock right now – these are ready to ship today.`} />}

      <ProductReviews productId={product.id} onChange={({ average, count }) => setProduct((p) => ({ ...p, rating_avg: average, rating_count: count }))} />

      {!productOut && product.related?.length > 0 && (
        <section className="mt-20" aria-labelledby="related-title">
          <SectionHeader eyebrow="You may also like" title={<span id="related-title">Related products</span>} link={cat ? { to: `/category/${cat.slug}`, label: `More ${cat.title.toLowerCase()}` } : undefined} />
          <div className="grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-4">
            {product.related.slice(0, 4).map((p) => <ProductCard key={p.id} product={p} />)}
          </div>
        </section>
      )}
    </div>
  );
}
