import type { InfiniteData, QueryClient, QueryKey } from '@tanstack/react-query';
import type { IdeaDTO, Paginated } from '@itsadate/shared';
import { ideaKeys } from './api';

/** The per-user saved list (`GET /me/saved`). Starts with 'me', so login and logout clear it. */
export const savedKeys = {
  list: ['me', 'saved'] as const,
};

type IdeaPages = InfiniteData<Paginated<IdeaDTO>, number>;

/** Every paged list that can hold a copy of an idea. */
export const IDEA_LIST_KEYS: readonly QueryKey[] = [
  ['ideas', 'list'],
  ideaKeys.mine,
  savedKeys.list,
];

function replaceIn(data: IdeaPages, id: string, update: (idea: IdeaDTO) => IdeaDTO): IdeaPages {
  return {
    ...data,
    pages: data.pages.map((p) => ({
      ...p,
      items: p.items.map((i) => (i.id === id ? update(i) : i)),
    })),
  };
}

/** The cache's copy of one idea: its detail entry, else the first list that holds it. */
export function findIdea(qc: QueryClient, id: string): IdeaDTO | undefined {
  const detail = qc.getQueryData<IdeaDTO>(ideaKeys.detail(id));
  if (detail) return detail;
  for (const prefix of IDEA_LIST_KEYS) {
    for (const [, data] of qc.getQueriesData<IdeaPages>({ queryKey: prefix })) {
      const found = data?.pages.flatMap((p) => p.items).find((i) => i.id === id);
      if (found) return found;
    }
  }
  return undefined;
}

/**
 * Applies `update` to one idea wherever the cache holds it: its detail entry and every copy
 * in the idea lists, "my ideas" and "saved". Returns a rollback that puts back that idea as it
 * was, and only that idea: pages loaded in between (a "Show more") stay.
 */
export function patchIdea(
  qc: QueryClient,
  id: string,
  update: (idea: IdeaDTO) => IdeaDTO,
): () => void {
  const restores: Array<() => void> = [];

  const detailKey = ideaKeys.detail(id);
  const detail = qc.getQueryData<IdeaDTO>(detailKey);
  if (detail) {
    qc.setQueryData<IdeaDTO>(detailKey, update(detail));
    restores.push(() => qc.setQueryData<IdeaDTO>(detailKey, (now) => (now ? detail : now)));
  }

  for (const prefix of IDEA_LIST_KEYS) {
    for (const [key, data] of qc.getQueriesData<IdeaPages>({ queryKey: prefix })) {
      const before = data?.pages.flatMap((p) => p.items).find((i) => i.id === id);
      if (!data || !before) continue;
      qc.setQueryData<IdeaPages>(key, replaceIn(data, id, update));
      restores.push(() =>
        qc.setQueryData<IdeaPages>(key, (now) => (now ? replaceIn(now, id, () => before) : now)),
      );
    }
  }

  return () => restores.forEach((restore) => restore());
}
