import { Navigate, Outlet, useLocation } from 'react-router';
import { useAuth } from '../hooks/useAuth';

/**
 * Layout route for admin pages. This only hides the UI: the backend still checks
 * the role on every admin request.
 */
export function AdminRoute() {
  const { user, isLoading } = useAuth();
  const location = useLocation();

  if (isLoading) {
    return (
      <p role="status" className="p-8 text-center font-mono text-sm text-ash">
        Loading…
      </p>
    );
  }

  if (!user) return <Navigate to="/login" replace state={{ from: location }} />;
  if (user.role !== 'ADMIN') return <Navigate to="/" replace />;

  return <Outlet />;
}
