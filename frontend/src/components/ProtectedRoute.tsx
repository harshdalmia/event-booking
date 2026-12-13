import { Navigate, Outlet, useLocation } from 'react-router';
import { useAuth } from '../hooks/useAuth';

/** Layout route: renders its child routes only for logged-in users. */
export function ProtectedRoute() {
  const { user, isLoading } = useAuth();
  const location = useLocation();

  if (isLoading) {
    return (
      <p role="status" className="p-8 text-center font-mono text-sm text-ash">
        Loading…
      </p>
    );
  }

  if (!user) {
    // Remember where they were going so LoginPage can send them back.
    return <Navigate to="/login" replace state={{ from: location }} />;
  }

  return <Outlet />;
}
