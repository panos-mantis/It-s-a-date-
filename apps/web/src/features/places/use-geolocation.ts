import { useCallback, useState } from 'react';

export type GeolocationStatus = 'idle' | 'locating' | 'located' | 'denied' | 'unavailable';
export interface Coords {
  lat: number;
  lng: number;
}

const OPTIONS: PositionOptions = {
  enableHighAccuracy: false,
  timeout: 15_000,
  maximumAge: 600_000,
};

/** Asks for the browser's position only when `request()` is called. */
export function useGeolocation() {
  const [status, setStatus] = useState<GeolocationStatus>('idle');
  const [coords, setCoords] = useState<Coords | null>(null);

  const request = useCallback(() => {
    if (typeof navigator === 'undefined' || !navigator.geolocation) {
      setStatus('unavailable');
      return;
    }
    setStatus('locating');
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setCoords({ lat: pos.coords.latitude, lng: pos.coords.longitude });
        setStatus('located');
      },
      (err) => {
        setCoords(null);
        setStatus(err.code === 1 ? 'denied' : 'unavailable');
      },
      OPTIONS,
    );
  }, []);

  return { status, coords, request };
}
