import { Link, NavLink, useNavigate } from 'react-router';
import { useAuth } from '../hooks/useAuth';

const linkClass = ({ isActive }: { isActive: boolean }) =>
  isActive ? 'font-semibold text-indigo-600' : 'text-gray-700 hover:text-indigo-600';

export function Navbar() {
  const { user, isLoading, logout } = useAuth();
  const navigate = useNavigate();

  const handleLogout = () => {
    logout();
    navigate('/login');
  };

  return (
    <header className="border-b bg-white">
      <nav className="mx-auto flex max-w-5xl items-center gap-6 px-4 py-3">
        <Link to="/" className="text-lg font-bold">
          EventBooking
        </Link>
        <NavLink to="/" end className={linkClass}>
          Events
        </NavLink>
        {user && (
          <NavLink to="/bookings" className={linkClass}>
            My bookings
          </NavLink>
        )}
        {user?.role === 'ADMIN' && (
          <NavLink to="/admin" className={linkClass}>
            Admin
          </NavLink>
        )}

        <div className="ml-auto flex items-center gap-4">
          {isLoading ? null : user ? (
            <>
              <span className="text-sm text-gray-600">{user.name}</span>
              <button onClick={handleLogout} className="rounded border px-3 py-1 text-sm hover:bg-gray-50">
                Log out
              </button>
            </>
          ) : (
            <>
              <NavLink to="/login" className={linkClass}>
                Log in
              </NavLink>
              <Link to="/register" className="rounded bg-indigo-600 px-3 py-1 text-sm text-white">
                Sign up
              </Link>
            </>
          )}
        </div>
      </nav>
    </header>
  );
}
