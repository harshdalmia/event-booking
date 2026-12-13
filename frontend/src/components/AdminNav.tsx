import { NavLink } from 'react-router';

const linkClass = ({ isActive }: { isActive: boolean }) =>
  `rounded-md px-3 py-1.5 text-sm font-medium transition ${
    isActive ? 'bg-bone text-ink' : 'text-ash hover:bg-white/[0.05] hover:text-bone'
  }`;

export function AdminNav() {
  return (
    <nav aria-label="Admin" className="mt-5 inline-flex gap-1 rounded-lg border border-line bg-coal p-1">
      <NavLink to="/admin" end className={linkClass}>
        Events
      </NavLink>
      <NavLink to="/admin/bookings" className={linkClass}>
        Bookings
      </NavLink>
    </nav>
  );
}
