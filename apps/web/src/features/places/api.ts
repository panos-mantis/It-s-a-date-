import { useMutation, useQuery } from '@tanstack/react-query';
import type { GeocodeDTO, PlaceDTO } from '@itsadate/shared';
import { api, ApiError } from '../../lib/api';

export interface PlacesSearch {
  ideaId: string;
  lat: number;
  lng: number;
  radius: number;
}

// Keys hold only the search, never per-user data, so they need no clearing on login or logout.
export const placesKeys = {
  search: (q: PlacesSearch) => ['places', q.ideaId, q.lat, q.lng, q.radius] as const,
};

export function usePlaces(q: PlacesSearch | null) {
  return useQuery<PlaceDTO[], ApiError>({
    queryKey: q ? placesKeys.search(q) : ['places', 'idle'],
    queryFn: ({ signal }) => {
      if (!q) throw new Error('usePlaces ran without a search');
      return api.get<PlaceDTO[]>('/places', {
        query: { ideaId: q.ideaId, lat: q.lat, lng: q.lng, radius: q.radius },
        signal,
      });
    },
    enabled: q !== null,
    retry: false, // a 502 shows at once instead of after 30 s of retries
    staleTime: 60 * 60_000,
  });
}

export function useGeocode() {
  return useMutation<GeocodeDTO, ApiError, string>({
    mutationKey: ['places', 'geocode'],
    mutationFn: (q) => api.get<GeocodeDTO>('/places/geocode', { query: { q } }),
  });
}
