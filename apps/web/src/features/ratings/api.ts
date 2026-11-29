import { useMutation, useQueryClient } from '@tanstack/react-query';
import type { IdeaDTO } from '@itsadate/shared';
import { api, ApiError } from '../../lib/api';
import { patchIdea } from '../ideas/cache';

const ratingPath = (id: string) => `/ideas/${encodeURIComponent(id)}/rating`;

/** Not optimistic: the average and count come from the server's answer. */
export function useSetRating(id: string) {
  const queryClient = useQueryClient();
  return useMutation<IdeaDTO, ApiError, { value: 1 | 2 | 3 | 4 | 5 }>({
    mutationKey: ['me', 'ratings', id],
    mutationFn: ({ value }) => api.put<IdeaDTO>(ratingPath(id), { value }),
    onSuccess: (idea) => {
      patchIdea(queryClient, id, () => idea);
    },
  });
}

export function useClearRating(id: string) {
  const queryClient = useQueryClient();
  return useMutation<IdeaDTO, ApiError, void>({
    mutationKey: ['me', 'ratings', id],
    mutationFn: () => api.delete<IdeaDTO>(ratingPath(id)),
    onSuccess: (idea) => {
      patchIdea(queryClient, id, () => idea);
    },
  });
}
