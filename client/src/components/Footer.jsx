import { Link } from 'react-router-dom';
import Logo from './Logo';
import { site, CATEGORIES } from '../config/site';

/** Port of Project A's green 3-column footer (replaces Project B's legacy footer). */
export default function Footer() {
  return (
    <footer className="mt-16 bg-brand px-6 pb-8 pt-14 text-white">
      <div className="mx-auto grid max-w-7xl gap-10 sm:grid-cols-2 lg:grid-cols-4">
        <div>
          <div className="inline-flex rounded-xl bg-white/5 p-1"><Logo inverted /></div>
          <p className="mt-3 text-sm text-white/60">{site.tagline}</p>
          <p className="mt-1 text-sm text-white/60">{site.subTagline}</p>
          <div className="mt-4 flex items-center gap-3">
            <a href="https://www.facebook.com/" target="_blank" rel="noreferrer" className="flex h-8 w-8 items-center justify-center rounded-full bg-white/10 transition-colors hover:bg-white/20" title="Facebook">
              <svg className="h-4 w-4" fill="currentColor" viewBox="0 0 24 24"><path d="M24 12.073c0-6.627-5.373-12-12-12s-12 5.373-12 12c0 5.99 4.388 10.954 10.125 11.854v-8.385H7.078v-3.47h3.047V9.43c0-3.007 1.792-4.669 4.533-4.669 1.312 0 2.686.235 2.686.235v2.953H15.83c-1.491 0-1.956.925-1.956 1.874v2.25h3.328l-.532 3.47h-2.796v8.385C19.612 23.027 24 18.062 24 12.073z" /></svg>
            </a>
            <a href={site.mapsUrl} target="_blank" rel="noreferrer" className="flex h-8 w-8 items-center justify-center rounded-full bg-white/10 transition-colors hover:bg-white/20" title="Google Maps">
              <svg className="h-4 w-4" fill="currentColor" viewBox="0 0 24 24"><path d="M12 2C8.13 2 5 5.13 5 9c0 5.25 7 13 7 13s7-7.75 7-13c0-3.87-3.13-7-7-7zm0 9.5c-1.38 0-2.5-1.12-2.5-2.5s1.12-2.5 2.5-2.5 2.5 1.12 2.5 2.5-1.12 2.5-2.5 2.5z" /></svg>
            </a>
          </div>
        </div>
        <div>
          <p className="mb-3 text-sm font-black">SHOP</p>
          <div className="space-y-1.5">
            <Link to="/products" className="block text-sm text-white/70 hover:text-white">All Products</Link>
            {CATEGORIES.map((c) => (
              <Link key={c.slug} to={`/category/${c.slug}`} className="block text-sm text-white/70 hover:text-white">{c.title}</Link>
            ))}
          </div>
        </div>
        <div>
          <p className="mb-3 text-sm font-black">QUICK LINKS</p>
          <div className="space-y-1.5">
            <Link to="/" className="block text-sm text-white/70 hover:text-white">Home</Link>
            <Link to="/about" className="block text-sm text-white/70 hover:text-white">About Us</Link>
            <Link to="/faq" className="block text-sm text-white/70 hover:text-white">FAQ</Link>
            <Link to="/contact" className="block text-sm text-white/70 hover:text-white">Contact Support</Link>
            <Link to="/privacy" className="block text-sm text-white/70 hover:text-white">Privacy Policy</Link>
            <Link to="/terms" className="block text-sm text-white/70 hover:text-white">Terms of Service</Link>
          </div>
        </div>
        <div>
          <p className="mb-3 text-sm font-black">GET IN TOUCH</p>
          <div className="space-y-1.5 text-sm text-white/70">
            <p>📞 {site.phone}</p>
            <a href={site.mapsUrl} target="_blank" rel="noreferrer" className="block hover:text-white">📍 {site.address}</a>
            <p>🕐 {site.hours}</p>
          </div>
          <div className="mt-4 flex flex-wrap items-center gap-2">
            {['gcash.png', 'maya.png', 'BDO.png', 'visa.png', 'mastercard.png'].map((f) => (
              <span key={f} className="flex h-8 items-center rounded-md bg-white px-2"><img src={`/images/products/${f}`} alt={f.split('.')[0]} className="h-5 w-auto object-contain" /></span>
            ))}
          </div>
        </div>
      </div>
      <div className="mx-auto mt-8 flex max-w-7xl justify-between border-t border-white/10 pt-5 text-xs text-white/40">
        <span>{site.year} {site.name} – Gear Up, Game On</span>
        <span>Built with MERN · Tailwind CSS</span>
      </div>
    </footer>
  );
}
