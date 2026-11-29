import {
  useInfiniteQuery,
  useMutation,
  useQueryClient,
  type InfiniteData,
} from '@tanstack/react-query';
import { PAGE_SIZE_DEFAULT, type IdeaDTO, type Paginated } from '@itsadate/shared';
import { api, ApiError } from '../../lib/api';
import { patchIdea, savedKeys } from '../ideas/cache';

export { savedKeys };

type IdeaPage = Paginated<IdeaDTO>;

function nextPage(last: IdeaPage): number | undefined {
  return last.page * last.pageSize < last.total ? last.page + 1 : undefined;
}

export function useSavedIdeas() {
  return useInfiniteQuery<
    IdeaPage,
    ApiError,
    InfiniteData<IdeaPage, number>,
    readonly unknown[],
    number
  >({
    queryKey: savedKeys.list,
    initialPageParam: 1,
    queryFn: ({ pageParam, signal }) =>
      api.get<IdeaPage>('/me/saved', {
        query: { page: pageParam, pageSize: PAGE_SIZE_DEFAULT },
        signal,
      }),
    getNextPageParam: nextPage,
  });
}

/** Saves or un-saves at once, then takes the server's idea. A failure puts things back. */
export function useToggleSave(id: string) {
  const queryClient = useQueryClient();
  return useMutation<IdeaDTO, ApiError, { save: boolean }, { rollback: () => void }>({
    mutationKey: ['me', 'saves', id],
    mutationFn: ({ save }) => {
      const path = `/ideas/${encodeURIComponent(id)}/save`;
      return save ? api.put<IdeaDTO>(path) : api.delete<IdeaDTO>(path);
    },
    onMutate: ({ save }) => ({
      rollback: patchIdea(queryClient, id, (idea) =>
        idea.saved === save
          ? idea
          : { ...idea, saved: save, saveCount: Math.max(0, idea.saveCount + (save ? 1 : -1)) },
      ),
    }),
    onError: (_error, _vars, context) => context?.rollback(),
    onSuccess: (idea) => {
      patchIdea(queryClient, id, () => idea);
      // The saved list is left as it is, so an un-saved card can be undone in place.
      return queryClient.invalidateQueries({ queryKey: savedKeys.list, refetchType: 'none' });
    },
  });
}
