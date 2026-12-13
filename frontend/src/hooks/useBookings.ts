import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { cancelBooking, createBooking, getMyBookings, listAllBookings, type BookingFilters } from '../api/bookings';

export const bookingKeys = {
  all: ['bookings'] as const,
  mine: () => [...bookingKeys.all, 'me'] as const,
  admin: (filters: BookingFilters) => [...bookingKeys.all, 'admin', filters] as const,
};

export function useMyBookings() {
  return useQuery({ queryKey: bookingKeys.mine(), queryFn: getMyBookings });
}

export function useCancelBooking() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: cancelBooking,
    onSuccess: () => {
      // Reload from the server so the page always matches the database.
      void queryClient.invalidateQueries({ queryKey: bookingKeys.all });
      // Cancelling frees seats, so any cached event data is out of date too.
      void queryClient.invalidateQueries({ queryKey: ['events'] });
    },
  });
}

export function useCreateBooking() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: createBooking,
    onSuccess: () => {
      // Seats changed: reload event data (list and detail) and the user's bookings.
      void queryClient.invalidateQueries({ queryKey: ['events'] });
      void queryClient.invalidateQueries({ queryKey: bookingKeys.all });
    },
  });
}

export function useAllBookings(filters: BookingFilters) {
  return useQuery({
    queryKey: bookingKeys.admin(filters),
    queryFn: () => listAllBookings(filters),
    placeholderData: keepPreviousData,
  });
}
