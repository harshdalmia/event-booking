import type { Pagination as PaginationInfo } from '../api/events';
import { smallButton } from '../lib/ui';

/** Previous / "Page X of Y" / Next. Renders nothing when everything fits on one page. */
export function Pagination({
  pagination,
  onPageChange,
}: {
  pagination: PaginationInfo;
  onPageChange: (page: number) => void;
}) {
  const { page, totalPages } = pagination;
  if (totalPages <= 1) return null;

  return (
    <nav aria-label="Pagination" className="mt-10 flex items-center justify-center gap-4">
      <button onClick={() => onPageChange(page - 1)} disabled={page <= 1} className={`${smallButton.ghost} px-3 py-1.5`}>
        <span aria-hidden="true">←</span> Previous
      </button>
      <span className="font-mono text-xs text-ash">
        Page {page} of {totalPages}
      </span>
      <button
        onClick={() => onPageChange(page + 1)}
        disabled={page >= totalPages}
        className={`${smallButton.ghost} px-3 py-1.5`}
      >
        Next <span aria-hidden="true">→</span>
      </button>
    </nav>
  );
}
