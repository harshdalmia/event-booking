import { Link } from 'react-router';

export function NotFoundPage() {
  return (
    <main className="mx-auto mt-16 max-w-md px-4 text-center">
      <p className="text-5xl font-bold text-indigo-600">404</p>
      <h1 className="mt-4 text-2xl font-semibold">Page not found</h1>
      <p className="mt-2 text-gray-600">The page you&apos;re looking for doesn&apos;t exist or has moved.</p>
      <Link to="/" className="mt-6 inline-block rounded bg-indigo-600 px-4 py-2 font-medium text-white">
        Back to events
      </Link>
    </main>
  );
}
