import { act, renderHook } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { useGeolocation } from './use-geolocation';

type Success = (p: { coords: { latitude: number; longitude: number } }) => void;
type Failure = (e: { code: number }) => void;

function stub(impl: (ok: Success, fail: Failure, opts: PositionOptions) => void) {
  const getCurrentPosition = vi.fn(impl);
  Object.defineProperty(navigator, 'geolocation', {
    value: { getCurrentPosition },
    configurable: true,
  });
  return getCurrentPosition;
}

afterEach(() => {
  Reflect.deleteProperty(navigator, 'geolocation');
});

describe('useGeolocation', () => {
  it('starts idle and locates on request', () => {
    const spy = stub((ok) => ok({ coords: { latitude: 37.7485, longitude: -122.4184 } }));
    const { result } = renderHook(() => useGeolocation());
    expect(result.current.status).toBe('idle');
    expect(result.current.coords).toBeNull();
    act(() => result.current.request());
    expect(result.current.status).toBe('located');
    expect(result.current.coords).toEqual({ lat: 37.7485, lng: -122.4184 });
    expect(spy.mock.calls[0]?.[2]).toEqual({
      enableHighAccuracy: false,
      timeout: 15_000,
      maximumAge: 600_000,
    });
  });

  it('reports locating while waiting', () => {
    stub(() => undefined);
    const { result } = renderHook(() => useGeolocation());
    act(() => result.current.request());
    expect(result.current.status).toBe('locating');
  });

  it('is denied on error code 1', () => {
    stub((_ok, fail) => fail({ code: 1 }));
    const { result } = renderHook(() => useGeolocation());
    act(() => result.current.request());
    expect(result.current.status).toBe('denied');
    expect(result.current.coords).toBeNull();
  });

  it('is unavailable on error code 3', () => {
    stub((_ok, fail) => fail({ code: 3 }));
    const { result } = renderHook(() => useGeolocation());
    act(() => result.current.request());
    expect(result.current.status).toBe('unavailable');
  });

  it('is unavailable with no geolocation support', () => {
    const { result } = renderHook(() => useGeolocation());
    act(() => result.current.request());
    expect(result.current.status).toBe('unavailable');
  });
});
