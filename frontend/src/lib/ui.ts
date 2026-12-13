/** Shared class names, so buttons and panels look the same on every page. */

const buttonBase =
  'inline-flex items-center justify-center gap-2 rounded-md px-4 py-2 text-sm font-semibold transition ' +
  'active:translate-y-px disabled:pointer-events-none disabled:opacity-45';

export const button = {
  primary: `${buttonBase} bg-signal text-ink hover:bg-signal-hi`,
  ghost: `${buttonBase} border border-line text-bone hover:border-ash/60 hover:bg-white/[0.04]`,
  danger: `${buttonBase} bg-bad text-ink hover:brightness-110`,
  dangerGhost: `${buttonBase} border border-bad/40 text-bad hover:bg-bad/10`,
};

/** Smaller buttons for table rows and inline actions. */
export const smallButton = {
  ghost: 'whitespace-nowrap rounded-md border border-line px-2.5 py-1 text-xs font-medium text-bone transition hover:border-ash/60 hover:bg-white/[0.04] disabled:opacity-45',
  primary: 'whitespace-nowrap rounded-md bg-signal px-2.5 py-1 text-xs font-semibold text-ink transition hover:bg-signal-hi disabled:opacity-45',
  danger: 'whitespace-nowrap rounded-md bg-bad px-2.5 py-1 text-xs font-semibold text-ink transition hover:brightness-110 disabled:opacity-45',
  dangerGhost: 'whitespace-nowrap rounded-md border border-bad/40 px-2.5 py-1 text-xs font-medium text-bad transition hover:bg-bad/10 disabled:opacity-45',
};

export const panel = 'rounded-lg border border-line bg-coal';

export const pageShell = 'mx-auto w-full max-w-6xl px-4 sm:px-6';
