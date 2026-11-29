import type { InfiniteData, QueryClient, QueryKey } from '@tanstack/react-query';
import type { IdeaDTO, Paginated } from '@itsadate/shared';
import { ideaKeys } from './api';

/** The per-user saved list (`GET /me/saved`). Starts with 'me', so login and logout clear it. */
export const savedKeys = {
  list: ['me', 'saved'] as const,
};

type IdeaPages = InfiniteData<Paginated<IdeaDTO>, number>;

const LIST_KEYS: readonly QueryKey[] = [['ideas', 'list'], ideaKeys.mine, savedKeys.list];

/**
 * Applies `update` to one idea wherever the cache holds it: its detail entry and every copy
 * in the idea lists, "my ideas" and "saved". Returns a rollback that restores exactly the
 * entries it changed.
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
    restores.push(() => qc.setQueryData<IdeaDTO>(detailKey, detail));
  }

  for (const prefix of LIST_KEYS) {
    for (const [key, data] of qc.getQueriesData<IdeaPages>({ queryKey: prefix })) {
      if (!data?.pages.some((p) => p.items.some((i) => i.id === id))) continue;
      qc.setQueryData<IdeaPages>(key, {
        ...data,
        pages: data.pages.map((p) => ({
          ...p,
          items: p.items.map((i) => (i.id === id ? update(i) : i)),
        })),
      });
      restores.push(() => qc.setQueryData<IdeaPages>(key, data));
    }
  }

  return () => restores.forEach((restore) => restore());
}
