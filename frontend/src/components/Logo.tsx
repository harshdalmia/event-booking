/** A ticket stub with a notch: the app's mark. Decorative. */
export function TicketMark({ className = 'h-5 w-5' }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true" className={className}>
      <path
        fill="currentColor"
        d="M3 6a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2v3a3 3 0 0 0 0 6v3a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-3a3 3 0 0 0 0-6V6Zm11 0v2h1.5V6H14Zm0 5v2h1.5v-2H14Zm0 5v2h1.5v-2H14Z"
      />
    </svg>
  );
}
