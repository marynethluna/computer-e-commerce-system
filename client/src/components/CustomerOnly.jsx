import { Link, Outlet } from 'react-router-dom';
import { useSession } from '../context/SessionContext';

/**
 * Wraps the customer-only store pages (/account/..., /orders, /checkout, /cart, /login, /register, password reset).
 * In a tab that is being used as the admin they show "Access denied" – the mirror of the admin panel refusing
 * customer tabs (see lib/tabRole.js). The server refuses the same calls from an admin tab (403).
 */
export default function CustomerOnly() {
  const { loading, adminTab } = useSession();
  if (loading) return <div className="min-h-[50vh]" />;
  return adminTab ? <AdminTabDenied /> : <Outlet />;
}

function AdminTabDenied() {
  return (
    <div className="container-page flex max-w-xl flex-col items-center py-24 text-center">
      <p className="font-display text-7xl font-semibold tracking-tight text-danger">403</p>
      <h1 className="mt-4 text-2xl font-semibold">Access denied</h1>
      <p className="mt-2 text-sm text-muted">This tab is signed in as the admin, so customer account pages can't be opened here. Use the store as a customer in a different tab.</p>
      <div className="mt-8 flex flex-wrap justify-center gap-3">
        <a href="/admin/dashboard" className="btn btn-primary">Back to admin panel</a>
        <Link to="/products" className="btn btn-secondary">Browse products</Link>
      </div>
    </div>
  );
}
