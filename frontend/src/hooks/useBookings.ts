import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { cancelBooking, getMyBookings } from '../api/bookings';

export const bookingKeys = {
  all: ['bookings'] as const,
  mine: () => [...bookingKeys.all, 'me'] as const,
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
