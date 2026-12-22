import { act, renderHook, waitFor } from '@testing-library/react';
import { QueryClient } from '@tanstack/react-query';
import { http, HttpResponse } from 'msw';
import type { ReactNode } from 'react';
import { describe, expect, it } from 'vitest';
import { AppProviders } from '../../app/providers';
import { ApiError } from '../../lib/api';
import { placeFixtures } from '../../test/fixtures/places';
import { geocodeFixture, placesStore } from '../../test/msw/places-handlers';
import { server } from '../../test/msw/server';
import { createTestQueryClient } from '../../test/render';
import { placesKeys, useGeocode, usePlaces } from './api';

function wrapper({ children }: { children: ReactNode }) {
  return <AppProviders queryClient={createTestQueryClient()}>{children}</AppProviders>;
}

const q = { ideaId: 'abc', lat: 37.75, lng: -122.42, radius: 3000 };

describe('placesKeys', () => {
  it('starts with places and holds the search', () =>
    expect(placesKeys.search(q)).toEqual(['places', 'abc', 37.75, -122.42, 3000]));
});

describe('usePlaces', () => {
  it('stays idle with a null query', () => {
    const { result } = renderHook(() => usePlaces(null), { wrapper });
    expect(result.current.fetchStatus).toBe('idle');
    expect(result.current.data).toBeUndefined();
  });

  it('loads places within the radius', async () => {
    const { result } = renderHook(() => usePlaces(q), { wrapper });
    await waitFor(() => expect(result.current.isSuccess).toBe(true));
    expect(result.current.data).toEqual(placeFixtures);
    const wide = renderHook(() => usePlaces({ ...q, radius: 2000 }), { wrapper });
    await waitFor(() => expect(wide.result.current.isSuccess).toBe(true));
    expect(wide.result.current.data).toHaveLength(3);
  });

  it('does not retry a 502', async () => {
    let calls = 0;
    server.use(
      http.get('*/api/v1/places', () => {
        calls += 1;
        return HttpResponse.json(
          { error: { code: 'UPSTREAM', message: "We couldn't reach the map service" } },
          { status: 502 },
        );
      }),
    );
    // No `retry` default here (createTestQueryClient turns retries off, which would hide a regression).
    const queryClient = new QueryClient({ defaultOptions: { queries: { retryDelay: 1 } } });
    const retryWrapper = ({ children }: { children: ReactNode }) => (
      <AppProviders queryClient={queryClient}>{children}</AppProviders>
    );
    const { result } = renderHook(() => usePlaces(q), { wrapper: retryWrapper });
    await waitFor(() => expect(result.current.isError).toBe(true));
    expect(result.current.error).toBeInstanceOf(ApiError);
    expect(result.current.error?.status).toBe(502);
    expect(calls).toBe(1);
  });

  it('errors in error mode', async () => {
    placesStore.mode = 'error';
    const { result } = renderHook(() => usePlaces(q), { wrapper });
    await waitFor(() => expect(result.current.isError).toBe(true));
  });
});

describe('useGeocode', () => {
  it('resolves a place', async () => {
    const { result } = renderHook(() => useGeocode(), { wrapper });
    await act(async () => {
      expect(await result.current.mutateAsync('94110')).toEqual(geocodeFixture);
    });
  });

  it('rejects with 404 on a miss', async () => {
    placesStore.geocodeMiss = true;
    const { result } = renderHook(() => useGeocode(), { wrapper });
    await act(async () => {
      await expect(result.current.mutateAsync('Oaklnd')).rejects.toMatchObject({ status: 404 });
    });
    await waitFor(() => expect(result.current.isError).toBe(true));
  });
});
