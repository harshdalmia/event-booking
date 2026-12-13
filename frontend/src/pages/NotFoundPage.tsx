import { Link } from 'react-router';
import { button } from '../lib/ui';

export function NotFoundPage() {
  return (
    <main className="mx-auto flex w-full max-w-xl flex-1 flex-col items-center justify-center px-4 py-20 text-center">
      <div aria-hidden="true" className="poster flex h-40 w-full items-center justify-center rounded-lg border border-line" data-category="SPORTS">
        <span className="font-display text-8xl font-bold tracking-tighter text-bone">404</span>
      </div>
      <h1 className="mt-10 font-display text-4xl font-bold tracking-tight">Page not found</h1>
      <p className="mt-3 text-ash">The page you&apos;re looking for doesn&apos;t exist or has moved.</p>
      <Link to="/" className={`${button.primary} mt-8`}>
        Back to events
      </Link>
    </main>
  );
}
