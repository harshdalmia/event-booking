import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  addSeats,
  createEvent,
  deleteEvent,
  getEvent,
  listEvents,
  updateEvent,
  type EventFilters,
  type EventUpdate,
} from '../api/events';

export const eventKeys = {
  all: ['events'] as const,
  list: (filters: EventFilters) => [...eventKeys.all, 'list', filters] as const,
  detail: (id: string) => [...eventKeys.all, 'detail', id] as const,
};

export function useEvents(filters: EventFilters) {
  return useQuery({
    queryKey: eventKeys.list(filters),
    queryFn: () => listEvents(filters),
    // Keep showing the current page while the next one loads, instead of flashing "Loading".
    placeholderData: keepPreviousData,
  });
}

export function useEvent(id: string) {
  return useQuery({
    queryKey: eventKeys.detail(id),
    queryFn: () => getEvent(id),
  });
}

/** Admin changes: afterwards every cached list and detail is reloaded. */
function useEventMutation<TVariables, TResult>(mutationFn: (variables: TVariables) => Promise<TResult>) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn,
    onSuccess: () => queryClient.invalidateQueries({ queryKey: eventKeys.all }),
  });
}

export function useCreateEvent() {
  return useEventMutation(createEvent);
}

export function useUpdateEvent() {
  return useEventMutation(({ id, input }: { id: string; input: EventUpdate }) => updateEvent(id, input));
}

export function useDeleteEvent() {
  return useEventMutation(deleteEvent);
}

export function useAddSeats() {
  return useEventMutation(({ id, seats, tierId }: { id: string; seats: number; tierId?: string }) =>
    addSeats(id, seats, tierId),
  );
}
