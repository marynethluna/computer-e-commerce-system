import { useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { ProductsAPI, CartAPI } from '../lib/api';
import { useSession } from '../context/SessionContext';
import { useToast } from '../context/ToastContext';
import { peso, imgSrc, FALLBACK_IMG } from '../lib/format';
import { Breadcrumb, Spinner } from '../components/PageHeader';
import { CartIcon, BoltIcon } from '../components/Icons';
import AddToCartButton from '../components/AddToCartButton';
import ProductCard from '../components/ProductCard';
import NotFound from './NotFound';
import { categoryBySlug } from '../config/site';

/** Port of Project A products/show.blade.php with Project B product data (product.php). */
export default function ProductDetail() {
  const { slug } = useParams();
  const navigate = useNavigate();
  const { isLoggedIn, setCartCount } = useSession();
  const { showToast } = useToast();
  const [product, setProduct] = useState(undefined);
  const [qty, setQty] = useState(1);
  const [buying, setBuying] = useState(false);

  useEffect(() => {
    setProduct(undefined);
    setQty(1);
    ProductsAPI.byId(slug).then(setProduct).catch(() => setProduct(null));
  }, [slug]);

  if (product === undefined) return <Spinner />;
  if (product === null) return <NotFound />;

  const available = Number(product.stock);
  const availLabel = available > 5 ? 'In Stock' : available > 0 ? 'Low Stock' : 'Unavailable';
  const availColor = available > 5 ? 'text-green-600' : available > 0 ? 'text-amber-600' : 'text-red-600';
  const cat = categoryBySlug(product.category);

  /** Buy Now → POST /cart/add {redirect:'checkout'} → session.selected_cart = [id] → /checkout (Project A) */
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
    <div className="mx-auto max-w-7xl px-6 py-6">
      <Breadcrumb items={[{ to: '/', label: 'Home' }, { to: '/products', label: 'Products' }, ...(cat ? [{ to: `/category/${cat.slug}`, label: cat.title }] : []), { label: product.name }]} />

      <div className="mb-10 grid gap-8 md:grid-cols-2">
        <div className="self-start md:sticky md:top-28">
          <div className="aspect-square overflow-hidden rounded-2xl border border-line-soft bg-white">
            <img src={imgSrc(product)} alt={product.name} onError={(e) => { e.currentTarget.src = FALLBACK_IMG; }} className="h-full w-full object-contain p-8" />
          </div>
        </div>

        <div>
          <div className="mb-3 flex flex-wrap items-center gap-1.5">
            {product.is_best_seller && <span className="inline-flex items-center gap-1 rounded-full bg-[#fff8e1] px-2.5 py-0.5 text-[11px] font-bold text-[#e65100]">🏆 Best Seller</span>}
            {product.is_new && <span className="inline-flex items-center gap-1 rounded-full bg-mint px-2.5 py-0.5 text-[11px] font-bold text-brand">✨ New</span>}
            <span className="inline-flex items-center gap-1 rounded-full bg-mint px-2.5 py-0.5 text-[11px] font-bold text-brand">🎮 {product.category}</span>
          </div>

          <h1 className="mb-1 text-2xl font-black sm:text-3xl">{product.name}</h1>
          <p className="mb-3 text-sm">
            <span className={`font-semibold ${availColor}`}>{availLabel}</span>
            <span className="mx-2 text-faint">|</span>
            <span className="text-muted">{available > 0 ? `${available} units available` : 'Restocking soon'}</span>
          </p>

          <div className="mb-4 rounded-xl bg-mint p-4">
            <p className="mb-1 text-[10px] font-bold uppercase tracking-wide text-muted">Price</p>
            <p className="text-3xl font-black text-brand">{peso(product.price)}</p>
            <p className="mt-0.5 text-xs text-muted">VAT inclusive · Ships same day for orders before 2 PM</p>
          </div>

          {product.description && <p className="mb-5 text-sm leading-relaxed text-muted">{product.description}</p>}

          <div className="mb-5 space-y-3">
            {available < 1 ? (
              <button disabled className="h-12 w-full cursor-not-allowed rounded-xl bg-gray-200 text-sm font-black text-gray-500">Temporarily Unavailable</button>
            ) : (
              <>
                <div className="flex items-center gap-3">
                  <div className="flex h-12 items-center overflow-hidden rounded-xl border border-line bg-white">
                    <button type="button" onClick={() => setQty((q) => Math.max(1, q - 1))} className="h-12 px-4 font-black transition-colors hover:bg-mint" aria-label="Decrease">−</button>
                    <span className="flex h-12 w-16 items-center justify-center border-x border-line text-sm font-bold">{qty}</span>
                    <button type="button" onClick={() => setQty((q) => Math.min(available, q + 1))} className="h-12 px-4 font-black transition-colors hover:bg-mint" aria-label="Increase">+</button>
                  </div>
                  <span className="text-xs font-bold text-muted">{available} available</span>
                </div>
                <div className="grid grid-cols-2 gap-3">
                  <AddToCartButton productId={product.id} qty={qty} size="lg">
                    <CartIcon className="h-5 w-5" /> Add to Cart
                  </AddToCartButton>
                  <button onClick={buyNow} disabled={buying} className="flex h-12 items-center justify-center gap-2 rounded-xl bg-orange-500 text-sm font-black text-white shadow-sm transition-all hover:bg-orange-600 active:scale-[0.98]">
                    <BoltIcon className="h-5 w-5" /> {buying ? 'Please wait…' : 'Buy Now'}
                  </button>
                </div>
              </>
            )}
          </div>

          <div className="mb-5 grid grid-cols-2 gap-3">
            {[
              ['🛡️', 'Warranty', 'Official brand warranty'],
              ['✅', 'Authentic', '100% genuine parts'],
              ['🚚', 'Same-Day Delivery', 'Orders before 2 PM'],
              ['🏬', 'Store Pick-Up', 'Free, ready in 1–3 hrs'],
            ].map(([i, t, s]) => (
              <div key={t} className="rounded-xl border border-line-soft bg-white p-3 text-center">
                <p className="mb-1 text-xl">{i}</p>
                <p className="text-xs font-black">{t}</p>
                <p className="text-[11px] text-muted">{s}</p>
              </div>
            ))}
          </div>
          <Link to={cat ? `/category/${cat.slug}` : '/products'} className="text-sm font-bold text-brand hover:underline">← Back to {cat ? cat.title : 'products'}</Link>
        </div>
      </div>

      {product.related?.length > 0 && (
        <section>
          <h2 className="mb-4 text-xl font-black">You may also like</h2>
          <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-4">
            {product.related.map((p) => <ProductCard key={p.id} product={p} />)}
          </div>
        </section>
      )}
    </div>
  );
}
