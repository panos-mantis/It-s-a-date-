import type { QueryClient } from '@tanstack/react-query';
import { act, renderHook, waitFor } from '@testing-library/react';
import { http, HttpResponse } from 'msw';
import type { ReactNode } from 'react';
import { describe, expect, it } from 'vitest';
import { AppProviders } from '../../app/providers';
import { createQueryClient } from '../../lib/query-client';
import { ideaFixtures } from '../../test/fixtures/ideas';
import { mayaId } from '../../test/fixtures/users';
import { engagementStore } from '../../test/msw/engagement-handlers';
import { authStore } from '../../test/msw/handlers';
import { ideaStore } from '../../test/msw/ideas-handlers';
import { server } from '../../test/msw/server';
import { authKeys } from '../auth/api';
import { ideaKeys } from '../ideas/api';
import { savedKeys } from '../ideas/cache';
import { useSavedIdeas, useToggleSave } from './api';

function setup() {
  const queryClient: QueryClient = createQueryClient();
  const wrapper = ({ children }: { children: ReactNode }) => (
    <AppProviders queryClient={queryClient}>{children}</AppProviders>
  );
  return { queryClient, wrapper };
}

function loginAsMaya() {
  authStore.addUser({ name: 'Maya Chen', email: 'maya.chen@example.com', password: 'secret123' });
  authStore.loginAs('maya.chen@example.com');
}

const idea = ideaFixtures.find((i) => i.status === 'approved' && !i.saved)!;
const detail = (qc: QueryClient) => qc.getQueryData<typeof idea>(ideaKeys.detail(idea.id));

describe('useToggleSave', () => {
  it("flips at once and keeps the server's count", async () => {
    loginAsMaya();
    const { queryClient, wrapper } = setup();
    queryClient.setQueryData(ideaKeys.detail(idea.id), idea);
    const { result } = renderHook(() => useToggleSave(idea.id), { wrapper });

    act(() => result.current.mutate({ save: true }));
    await waitFor(() =>
      expect(detail(queryClient)).toMatchObject({ saved: true, saveCount: idea.saveCount + 1 }),
    );

    await waitFor(() => expect(result.current.isSuccess).toBe(true));
    expect(detail(queryClient)).toMatchObject({ saved: true, saveCount: idea.saveCount + 1 });
    expect(ideaStore.find(idea.id)?.saveCount).toBe(idea.saveCount + 1);

    act(() => result.current.mutate({ save: false }));
    await waitFor(() =>
      expect(detail(queryClient)).toMatchObject({ saved: false, saveCount: idea.saveCount }),
    );
    await waitFor(() => expect(ideaStore.find(idea.id)?.saveCount).toBe(idea.saveCount));
    await waitFor(() => expect(result.current.isSuccess).toBe(true));
    expect(detail(queryClient)).toMatchObject({ saved: false, saveCount: idea.saveCount });
  });

  it('only marks the saved list stale after success, without refetching it', async () => {
    loginAsMaya();
    const { queryClient, wrapper } = setup();
    queryClient.setQueryData(savedKeys.list, { pages: [], pageParams: [] });
    const { result } = renderHook(() => useToggleSave(idea.id), { wrapper });
    await act(() => result.current.mutateAsync({ save: true }));
    expect(queryClient.getQueryState(savedKeys.list)?.isInvalidated).toBe(true);
    expect(queryClient.getQueryState(savedKeys.list)?.fetchStatus).toBe('idle');
  });

  it('rolls back on 404 and on network error', async () => {
    loginAsMaya();
    const { queryClient, wrapper } = setup();
    queryClient.setQueryData(ideaKeys.detail(idea.id), idea);
    const { result } = renderHook(() => useToggleSave(idea.id), { wrapper });

    engagementStore.failNext(404);
    act(() => result.current.mutate({ save: true }));
    await waitFor(() => expect(result.current.isError).toBe(true));
    expect(result.current.error?.status).toBe(404);
    expect(detail(queryClient)).toEqual(idea);

    server.use(http.put('*/api/v1/ideas/:id/save', () => HttpResponse.error()));
    act(() => result.current.mutate({ save: true }));
    await waitFor(() => expect(result.current.error?.status).toBe(0));
    expect(detail(queryClient)).toEqual(idea);
  });

  it('a 401 rolls back and clears the session', async () => {
    loginAsMaya();
    const { queryClient, wrapper } = setup();
    queryClient.setQueryData(authKeys.me, authStore.sessionUser());
    queryClient.setQueryData(ideaKeys.detail(idea.id), idea);
    const { result } = renderHook(() => useToggleSave(idea.id), { wrapper });

    engagementStore.failNext(401);
    act(() => result.current.mutate({ save: true }));
    await waitFor(() => expect(result.current.isError).toBe(true));
    expect(detail(queryClient)).toEqual(idea);
    expect(queryClient.getQueryData(authKeys.me)).toBeNull();
  });
});

describe('useSavedIdeas', () => {
  it('loads pages', async () => {
    loginAsMaya();
    const base = ideaFixtures[2]!;
    const ids = Array.from({ length: 30 }, (_, i) => `bulk-${i}`);
    ideaStore.set(ids.map((id) => ({ ...base, id, title: id, saved: false })));
    engagementStore.seedSaves(mayaId, ids);
    const { wrapper } = setup();
    const { result } = renderHook(() => useSavedIdeas(), { wrapper });
    await waitFor(() => expect(result.current.isSuccess).toBe(true));
    expect(result.current.data?.pages[0]?.items).toHaveLength(24);
    expect(result.current.hasNextPage).toBe(true);
    await act(() => result.current.fetchNextPage());
    await waitFor(() => expect(result.current.data?.pages).toHaveLength(2));
    expect(result.current.data?.pages[1]?.items).toHaveLength(6);
    expect(result.current.hasNextPage).toBe(false);
  });
});

describe('useToggleSave rapid taps', () => {
  it('save then unsave back to back ends unsaved in the cache and on the server', async () => {
    loginAsMaya();
    const { queryClient, wrapper } = setup();
    queryClient.setQueryData(ideaKeys.detail(idea.id), idea);
    const { result } = renderHook(() => useToggleSave(idea.id), { wrapper });

    act(() => {
      result.current.mutate({ save: true });
      result.current.mutate({ save: false });
    });
    await waitFor(() => expect(queryClient.isMutating()).toBe(0));

    expect(detail(queryClient)).toMatchObject({ saved: false, saveCount: idea.saveCount });
    expect(ideaStore.find(idea.id)).toMatchObject({ saved: false, saveCount: idea.saveCount });
  });

  it('keeps the heart on the last tap while the first answer is still in flight', async () => {
    loginAsMaya();
    const { queryClient, wrapper } = setup();
    queryClient.setQueryData(ideaKeys.detail(idea.id), idea);
    const { result } = renderHook(() => useToggleSave(idea.id), { wrapper });
    const seen: boolean[] = [];
    const unsubscribe = queryClient
      .getQueryCache()
      .subscribe(() => seen.push(detail(queryClient)?.saved ?? false));

    act(() => {
      result.current.mutate({ save: true });
      result.current.mutate({ save: false });
    });
    await waitFor(() => expect(queryClient.isMutating()).toBe(0));
    unsubscribe();

    // Once the second tap is applied the heart never flickers back to saved.
    const lastTap = seen.lastIndexOf(true);
    expect(seen.slice(lastTap + 1).every((s) => !s)).toBe(true);
    expect(detail(queryClient)?.saved).toBe(false);
  });

  it('when the first tap fails and the second succeeds, ends in the second tap state', async () => {
    loginAsMaya();
    const { queryClient, wrapper } = setup();
    queryClient.setQueryData(ideaKeys.detail(idea.id), idea);
    const { result } = renderHook(() => useToggleSave(idea.id), { wrapper });

    engagementStore.failNext(500);
    act(() => {
      result.current.mutate({ save: true });
      result.current.mutate({ save: false });
    });
    await waitFor(() => expect(queryClient.isMutating()).toBe(0));

    expect(detail(queryClient)).toMatchObject({ saved: false, saveCount: idea.saveCount });
    expect(ideaStore.find(idea.id)).toMatchObject({ saved: false, saveCount: idea.saveCount });
  });

  it('when both taps fail, restores the idea from before the first tap', async () => {
    loginAsMaya();
    const { queryClient, wrapper } = setup();
    queryClient.setQueryData(ideaKeys.detail(idea.id), idea);
    server.use(
      http.put('*/api/v1/ideas/:id/save', () => HttpResponse.error()),
      http.delete('*/api/v1/ideas/:id/save', () => HttpResponse.error()),
    );
    const { result } = renderHook(() => useToggleSave(idea.id), { wrapper });

    act(() => {
      result.current.mutate({ save: true });
      result.current.mutate({ save: false });
    });
    await waitFor(() => expect(queryClient.isMutating()).toBe(0));

    expect(detail(queryClient)).toEqual(idea);
  });
});
