import type { ReactNode } from 'react';
import type { Category } from '../api/events';
import { categoryLabel } from '../lib/format';

const STACK: { category: Category; tilt: string; place: string }[] = [
  // Fanned out left to right, so each card's word (bottom left) stays visible.
  { category: 'THEATRE', tilt: '-rotate-6', place: 'left-0 top-4' },
  { category: 'SPORTS', tilt: 'rotate-3', place: 'left-40 top-16' },
  { category: 'CONCERT', tilt: '-rotate-2', place: 'left-80 top-28' },
];

/** Log in, sign up and password pages: the form, with a stack of ticket posters beside it on wide screens. */
export function AuthLayout({ children }: { children: ReactNode }) {
  return (
    <main className="mx-auto grid w-full max-w-6xl flex-1 items-center gap-12 px-4 py-12 sm:px-6 lg:grid-cols-2 lg:py-20">
      <div aria-hidden="true" className="relative hidden h-[420px] lg:block">
        {STACK.map(({ category, tilt, place }) => (
          <div
            key={category}
            data-category={category}
            className={`poster absolute h-64 w-52 rounded-lg border border-line shadow-[0_30px_60px_-20px_rgb(0_0_0/0.8)] ${tilt} ${place}`}
          >
            <span className="absolute top-4 left-4 font-mono text-[10px] tracking-[0.18em] text-bone/70 uppercase">
              Admit one
            </span>
            <span className="absolute bottom-4 left-4 font-display text-3xl font-bold uppercase">
              {categoryLabel(category)}
            </span>
          </div>
        ))}
      </div>
      <div className="mx-auto w-full max-w-sm">{children}</div>
    </main>
  );
}
