import { Link } from 'react-router-dom';

export default function NotFound() {
  return (
    <div className="container-page flex max-w-xl flex-col items-center py-24 text-center">
      <p className="font-display text-7xl font-semibold tracking-tight text-primary">404</p>
      <h1 className="mt-4 text-2xl font-semibold">Page not found</h1>
      <p className="mt-2 text-sm text-muted">The page or product you're looking for doesn't exist or has moved.</p>
      <div className="mt-8 flex gap-3">
        <Link to="/products" className="btn btn-primary">Browse products</Link>
        <Link to="/" className="btn btn-secondary">Go home</Link>
      </div>
    </div>
  );
}
