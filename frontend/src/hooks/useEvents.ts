import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { listEvents, type EventFilters } from '../api/events';

export const eventKeys = {
  all: ['events'] as const,
  list: (filters: EventFilters) => [...eventKeys.all, 'list', filters] as const,
};

export function useEvents(filters: EventFilters) {
  return useQuery({
    queryKey: eventKeys.list(filters),
    queryFn: () => listEvents(filters),
    // Keep showing the current page while the next one loads, instead of flashing "Loading".
    placeholderData: keepPreviousData,
  });
}
