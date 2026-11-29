import type { GeocodeDTO } from '@itsadate/shared';
import { delay, http, HttpResponse, type RequestHandler } from 'msw';
import { placeFixtures } from '../fixtures/places';

type PlacesMode = 'ok' | 'empty' | 'error' | 'slow';

export const placesStore: { mode: PlacesMode; geocodeMiss: boolean; reset(): void } = {
  mode: 'ok',
  geocodeMiss: false,
  reset() {
    this.mode = 'ok';
    this.geocodeMiss = false;
  },
};

export const geocodeFixture: GeocodeDTO = { lat: 37.7485, lng: -122.4184, label: '94110' };

function errorResponse(status: number, code: string, message: string) {
  return HttpResponse.json({ error: { code, message } }, { status });
}

export const placesHandlers: RequestHandler[] = [
  http.get('*/api/v1/places/geocode', () => {
    if (placesStore.geocodeMiss)
      return errorResponse(404, 'NOT_FOUND', "We couldn't find that place");
    return HttpResponse.json(geocodeFixture);
  }),
  http.get('*/api/v1/places', async ({ request }) => {
    const { mode } = placesStore;
    if (mode === 'error')
      return errorResponse(502, 'UPSTREAM', "We couldn't reach the map service");
    if (mode === 'empty') return HttpResponse.json([]);
    if (mode === 'slow') await delay('infinite');
    const radius = Number(new URL(request.url).searchParams.get('radius') ?? 3000);
    return HttpResponse.json(placeFixtures.filter((p) => p.distanceM <= radius));
  }),
];
