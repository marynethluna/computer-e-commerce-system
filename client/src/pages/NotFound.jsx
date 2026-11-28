import { Link } from 'react-router-dom';

export default function NotFound() {
  return (
    <div className="mx-auto max-w-xl px-6 py-24 text-center">
      <p className="text-6xl font-black text-brand">404</p>
      <h1 className="mt-3 text-2xl font-black">Page not found</h1>
      <p className="mt-2 text-sm text-muted">The page or product you're looking for doesn't exist.</p>
      <Link to="/products" className="mt-6 inline-flex rounded-xl bg-brand px-6 py-2.5 text-sm font-bold text-white hover:bg-brand-dark">Browse Products</Link>
    </div>
  );
}
