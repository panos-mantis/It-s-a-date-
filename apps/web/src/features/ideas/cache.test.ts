import type { InfiniteData, QueryClient } from '@tanstack/react-query';
import type { IdeaDTO, Paginated } from '@itsadate/shared';
import { describe, expect, it } from 'vitest';
import { ideaFixtures } from '../../test/fixtures/ideas';
import { createTestQueryClient } from '../../test/render';
import { ideaKeys } from './api';
import { patchIdea, savedKeys } from './cache';

type Pages = InfiniteData<Paginated<IdeaDTO>, number>;

const [a, b, c] = ideaFixtures as [IdeaDTO, IdeaDTO, IdeaDTO];

function pages(...groups: IdeaDTO[][]): Pages {
  return {
    pageParams: groups.map((_, i) => i + 1),
    pages: groups.map((items, i) => ({ items, page: i + 1, pageSize: 2, total: 99 })),
  };
}

const items = (qc: QueryClient, key: readonly unknown[]) =>
  qc.getQueryData<Pages>(key)?.pages.flatMap((p) => p.items);

describe('patchIdea', () => {
  it('updates detail and every list copy, and rollback restores them', () => {
    const qc = createTestQueryClient();
    const search = { q: '', tag: '', budget: '', duration: '', sort: 'new' } as const;
    qc.setQueryData(ideaKeys.detail(a.id), a);
    qc.setQueryData(ideaKeys.detail(b.id), b);
    qc.setQueryData(ideaKeys.list(search), pages([a, b], [c]));
    qc.setQueryData(ideaKeys.mine, pages([c, a]));
    qc.setQueryData(savedKeys.list, pages([b], [a]));
    const before = {
      list: qc.getQueryData(ideaKeys.list(search)),
      mine: qc.getQueryData(ideaKeys.mine),
      saved: qc.getQueryData(savedKeys.list),
    };

    const rollback = patchIdea(qc, a.id, (i) => ({ ...i, saveCount: 77 }));

    expect(qc.getQueryData<IdeaDTO>(ideaKeys.detail(a.id))?.saveCount).toBe(77);
    expect(qc.getQueryData<IdeaDTO>(ideaKeys.detail(b.id))).toBe(b);
    expect(items(qc, ideaKeys.list(search))?.map((i) => i.saveCount)).toEqual([
      77,
      b.saveCount,
      c.saveCount,
    ]);
    expect(items(qc, ideaKeys.mine)?.map((i) => i.saveCount)).toEqual([c.saveCount, 77]);
    expect(items(qc, savedKeys.list)?.map((i) => i.saveCount)).toEqual([b.saveCount, 77]);

    rollback();

    expect(qc.getQueryData(ideaKeys.detail(a.id))).toEqual(a);
    expect(qc.getQueryData(ideaKeys.list(search))).toEqual(before.list);
    expect(qc.getQueryData(ideaKeys.mine)).toEqual(before.mine);
    expect(qc.getQueryData(savedKeys.list)).toEqual(before.saved);
  });
});
