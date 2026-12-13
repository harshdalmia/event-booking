import { NavLink } from 'react-router';

const linkClass = ({ isActive }: { isActive: boolean }) =>
  `rounded px-3 py-1 text-sm ${isActive ? 'bg-indigo-600 text-white' : 'border hover:bg-gray-50'}`;

export function AdminNav() {
  return (
    <nav aria-label="Admin" className="mt-4 flex gap-2">
      <NavLink to="/admin" end className={linkClass}>
        Events
      </NavLink>
      <NavLink to="/admin/bookings" className={linkClass}>
        Bookings
      </NavLink>
    </nav>
  );
}
