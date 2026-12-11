import {
  useInfiniteQuery,
  useMutation,
  useQueryClient,
  type InfiniteData,
  type QueryClient,
} from '@tanstack/react-query';
import { PAGE_SIZE_DEFAULT, type IdeaDTO, type Paginated } from '@itsadate/shared';
import { api, ApiError } from '../../lib/api';
import { ideaKeys } from '../ideas/api';
import { IDEA_LIST_KEYS, patchIdea, savedKeys } from '../ideas/cache';

export { savedKeys };

type IdeaPage = Paginated<IdeaDTO>;
type SavedPages = InfiniteData<IdeaPage, number>;

function nextPage(last: IdeaPage): number | undefined {
  return last.page * last.pageSize < last.total ? last.page + 1 : undefined;
}

export function useSavedIdeas() {
  return useInfiniteQuery<IdeaPage, ApiError, SavedPages, readonly unknown[], number>({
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

/**
 * The saved list as the person sees it. An un-saved idea stays in the cache with `saved: false`
 * until the list reloads, so Undo can put it back in place; it is not shown or counted.
 * `removed` counts those ideas: while there are any, the server's pages have shifted.
 */
export function savedView(data: SavedPages | undefined): {
  items: IdeaDTO[];
  removed: number;
  total: number | undefined;
} {
  const all = data?.pages.flatMap((p) => p.items) ?? [];
  const items = all.filter((i) => i.saved);
  const removed = all.length - items.length;
  const serverTotal = data?.pages.at(-1)?.total;
  return {
    items,
    removed,
    total: serverTotal === undefined ? undefined : Math.max(0, serverTotal - removed),
  };
}

function inSavedList(queryClient: QueryClient, id: string): boolean {
  const data = queryClient.getQueryData<SavedPages>(savedKeys.list);
  return data?.pages.some((p) => p.items.some((i) => i.id === id)) ?? false;
}

/** Lists whose "Show more" is in flight. Cancelling one loses the page, so it is run again. */
function loadingMore(queryClient: QueryClient) {
  return IDEA_LIST_KEYS.flatMap((queryKey) =>
    queryClient.getQueryCache().findAll({ queryKey, fetchStatus: 'fetching' }),
  ).flatMap((query) => {
    const meta = query.state.fetchMeta;
    return meta?.fetchMore ? [{ query, meta }] : [];
  });
}

/** Every save or un-save of one idea runs under this key. */
export const saveMutationKey = (id: string) => ['me', 'saves', id] as const;

// One burst of taps on an idea shares one rollback point: the cache as it was before the first.
const bursts = new Map<string, { rollback: () => void; settled: boolean }>();

/**
 * Saves or un-saves at once, then takes the server's idea. A failure puts things back.
 * Taps on one idea run one after another; only the last one in a burst writes the server's
 * answer or rolls back, so the cache and the server both end in the state of the last tap.
 */
export function useToggleSave(id: string) {
  const queryClient = useQueryClient();
  const mutationKey = saveMutationKey(id);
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
      const paging = loadingMore(queryClient);
      // A fetch already in flight must not overwrite the optimistic change with older data.
      await Promise.all([
        queryClient.cancelQueries({ queryKey: ideaKeys.detail(id) }),
        ...IDEA_LIST_KEYS.map((queryKey) => queryClient.cancelQueries({ queryKey })),
      ]);
      const rollback = patchIdea(queryClient, id, (idea) =>
        idea.saved === save
          ? idea
          : { ...idea, saved: save, saveCount: Math.max(0, idea.saveCount + (save ? 1 : -1)) },
      );
      // The cancelled "Show more" starts again from the changed pages, so its page still arrives.
      for (const { query, meta } of paging) {
        void query.fetch(undefined, { meta }).catch(() => undefined);
      }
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
        for (const queryKey of IDEA_LIST_KEYS) void queryClient.invalidateQueries({ queryKey });
      } else {
        burst.rollback();
      }
    },
    onSuccess: (idea, { save }) => {
      if (othersPending()) {
        const burst = bursts.get(id);
        if (burst) burst.settled = true;
        return;
      }
      bursts.delete(id);
      patchIdea(queryClient, id, () => idea);
      // The saved list keeps an un-saved card (hidden) so Undo can put it back in place. A save
      // the list no longer holds, such as an Undo after the list reloaded, has to be fetched.
      const fetchNow = save && !inSavedList(queryClient, id);
      return queryClient.invalidateQueries({
        queryKey: savedKeys.list,
        refetchType: fetchNow ? 'active' : 'none',
      });
    },
  });
}
