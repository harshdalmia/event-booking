import { Link, NavLink, useNavigate } from 'react-router';
import { useAuth } from '../hooks/useAuth';
import { button, pageShell } from '../lib/ui';
import { TicketMark } from './Logo';

const linkClass = ({ isActive }: { isActive: boolean }) =>
  `relative whitespace-nowrap py-1 text-sm transition after:absolute after:inset-x-0 after:-bottom-[13px] after:h-0.5 ${
    isActive ? 'text-bone after:bg-signal' : 'text-ash hover:text-bone after:bg-transparent'
  }`;

export function Navbar() {
  const { user, isLoading, logout } = useAuth();
  const navigate = useNavigate();

  const handleLogout = () => {
    logout();
    navigate('/login');
  };

  return (
    <header className="sticky top-0 z-30 border-b border-line bg-ink/95">
      {/* Phones: logo and account on the first row, page links on a second row. */}
      <nav className={`${pageShell} flex flex-wrap items-center gap-x-8 gap-y-3 py-3`}>
        <Link to="/" className="flex items-center gap-2 font-display text-lg font-bold tracking-tight">
          <TicketMark className="h-5 w-5 -rotate-12 text-signal" />
          EventBooking
        </Link>

        <div className="order-last flex w-full gap-6 border-t border-line pt-3 md:order-none md:w-auto md:border-0 md:pt-0">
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
        </div>

        <div className="ml-auto flex items-center gap-3">
          {isLoading ? null : user ? (
            <>
              <span className="hidden max-w-40 truncate text-sm text-ash sm:inline">{user.name}</span>
              <button onClick={handleLogout} className={`${button.ghost} px-3 py-1.5`}>
                Log out
              </button>
            </>
          ) : (
            <>
              <NavLink to="/login" className={linkClass}>
                Log in
              </NavLink>
              <Link to="/register" className={`${button.primary} px-3 py-1.5`}>
                Sign up
              </Link>
            </>
          )}
        </div>
      </nav>
    </header>
  );
}
