import {
  useInfiniteQuery,
  useMutation,
  useQueryClient,
  type InfiniteData,
} from '@tanstack/react-query';
import { PAGE_SIZE_DEFAULT, type IdeaDTO, type Paginated } from '@itsadate/shared';
import { api, ApiError } from '../../lib/api';
import { ideaKeys } from '../ideas/api';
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
// One burst of taps on an idea shares one rollback point: the cache as it was before the first.
const bursts = new Map<string, { rollback: () => void; settled: boolean }>();

/**
 * Saves or un-saves at once, then takes the server's idea. A failure puts things back.
 * Taps on one idea run one after another; only the last one in a burst writes the server's
 * answer or rolls back, so the cache and the server both end in the state of the last tap.
 */
export function useToggleSave(id: string) {
  const queryClient = useQueryClient();
  const mutationKey = ['me', 'saves', id] as const;
  const othersPending = () => queryClient.isMutating({ mutationKey }) > 1;
  return useMutation<IdeaDTO, ApiError, { save: boolean }, undefined>({
    mutationKey,
    scope: { id: `save-${id}` },
    mutationFn: ({ save }) => {
      const path = `/ideas/${encodeURIComponent(id)}/save`;
      return save ? api.put<IdeaDTO>(path) : api.delete<IdeaDTO>(path);
    },
    onMutate: async ({ save }) => {
      const first = queryClient.isMutating({ mutationKey }) <= 1;
      // A fetch already in flight must not overwrite the optimistic change with older data.
      await Promise.all([
        queryClient.cancelQueries({ queryKey: ideaKeys.detail(id) }),
        queryClient.cancelQueries({ queryKey: ['ideas', 'list'] }),
        queryClient.cancelQueries({ queryKey: ideaKeys.mine }),
        queryClient.cancelQueries({ queryKey: savedKeys.list }),
      ]);
      const rollback = patchIdea(queryClient, id, (idea) =>
        idea.saved === save
          ? idea
          : { ...idea, saved: save, saveCount: Math.max(0, idea.saveCount + (save ? 1 : -1)) },
      );
      if (first) bursts.set(id, { rollback, settled: false });
      return undefined;
    },
    onError: () => {
      if (othersPending()) return;
      const burst = bursts.get(id);
      bursts.delete(id);
      if (!burst) return;
      if (burst.settled) {
        // An earlier tap did reach the server, so the old snapshot is wrong: ask for the truth.
        void queryClient.invalidateQueries({ queryKey: ideaKeys.detail(id) });
        void queryClient.invalidateQueries({ queryKey: ['ideas', 'list'] });
        void queryClient.invalidateQueries({ queryKey: ideaKeys.mine });
        void queryClient.invalidateQueries({ queryKey: savedKeys.list });
      } else {
        burst.rollback();
      }
    },
    onSuccess: (idea) => {
      if (othersPending()) {
        const burst = bursts.get(id);
        if (burst) burst.settled = true;
        return;
      }
      bursts.delete(id);
      patchIdea(queryClient, id, () => idea);
      // The saved list is left as it is, so an un-saved card can be undone in place.
      return queryClient.invalidateQueries({ queryKey: savedKeys.list, refetchType: 'none' });
    },
  });
}
