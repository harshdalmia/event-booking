import { useState } from 'react';
import type { Category } from '../api/events';
import { categoryLabel } from '../lib/format';

interface Props {
  imageUrl: string | null;
  category: Category;
  className?: string;
  /** Size of the category word on the drawn poster. */
  posterText?: 'sm' | 'lg';
  /** Above the fold (e.g. the event page header): load it straight away. */
  eager?: boolean;
}

/**
 * The event's image, or a drawn poster for its category when there is none or it fails to load.
 * Decorative (alt=""): the event's name is always shown next to it.
 */
export function EventImage({ imageUrl, category, className = '', posterText = 'sm', eager = false }: Props) {
  // Remember which URL failed, so a new URL (after an edit) gets a fresh try.
  const [failedUrl, setFailedUrl] = useState<string | null>(null);

  if (imageUrl && imageUrl !== failedUrl) {
    return (
      <img
        src={imageUrl}
        alt=""
        loading={eager ? 'eager' : 'lazy'}
        decoding="async"
        onError={() => setFailedUrl(imageUrl)}
        className={`object-cover ${className}`}
      />
    );
  }

  return (
    <div data-testid="event-poster" data-category={category} aria-hidden="true" className={`poster ${className}`}>
      <span
        className={`absolute bottom-3 left-4 font-display font-bold tracking-tight text-bone/90 uppercase ${
          posterText === 'lg' ? 'text-5xl sm:text-7xl' : 'text-3xl'
        }`}
      >
        {categoryLabel(category)}
      </span>
    </div>
  );
}
