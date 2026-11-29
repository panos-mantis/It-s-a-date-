import type { QueryClient } from '@tanstack/react-query';
import { act, renderHook, waitFor } from '@testing-library/react';
import type { ReactNode } from 'react';
import { describe, expect, it } from 'vitest';
import { AppProviders } from '../../app/providers';
import { createQueryClient } from '../../lib/query-client';
import { ideaFixtures } from '../../test/fixtures/ideas';
import { authStore } from '../../test/msw/handlers';
import { ideaKeys } from '../ideas/api';
import { useClearRating, useSetRating } from './api';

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

const unrated = ideaFixtures.find((i) => i.status === 'approved' && i.myRating === null)!;
const rated = ideaFixtures.find((i) => i.status === 'approved' && i.myRating !== null)!;
const detail = (qc: QueryClient, id: string) =>
  qc.getQueryData<typeof unrated>(ideaKeys.detail(id));

describe('useSetRating', () => {
  it('patches avg, count and myRating from the response', async () => {
    loginAsMaya();
    const { queryClient, wrapper } = setup();
    queryClient.setQueryData(ideaKeys.detail(unrated.id), unrated);
    const { result } = renderHook(() => useSetRating(unrated.id), { wrapper });

    await act(() => result.current.mutateAsync({ value: 5 }));

    const count = unrated.ratingCount + 1;
    const avg = Math.round(((unrated.ratingAvg * unrated.ratingCount + 5) / count) * 10) / 10;
    expect(detail(queryClient, unrated.id)).toMatchObject({
      myRating: 5,
      ratingCount: count,
      ratingAvg: avg,
    });
  });

  it('waits for the server instead of guessing', async () => {
    loginAsMaya();
    const { queryClient, wrapper } = setup();
    queryClient.setQueryData(ideaKeys.detail(unrated.id), unrated);
    const { result } = renderHook(() => useSetRating(unrated.id), { wrapper });
    act(() => result.current.mutate({ value: 4 }));
    expect(detail(queryClient, unrated.id)).toBe(unrated);
    await waitFor(() => expect(result.current.isSuccess).toBe(true));
  });
});

describe('useClearRating', () => {
  it('sets myRating to null', async () => {
    loginAsMaya();
    const { queryClient, wrapper } = setup();
    queryClient.setQueryData(ideaKeys.detail(rated.id), rated);
    const { result } = renderHook(() => useClearRating(rated.id), { wrapper });

    await act(() => result.current.mutateAsync());

    expect(detail(queryClient, rated.id)).toMatchObject({
      myRating: null,
      ratingCount: rated.ratingCount - 1,
    });
  });
});
