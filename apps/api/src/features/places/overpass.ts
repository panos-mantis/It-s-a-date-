import { PLACES_RESULTS_MAX } from '@itsadate/shared';
import type { PlaceDTO, PlaceType } from '@itsadate/shared';
import { haversineM, roundCoord } from './geo.js';
import type { LatLng } from './geo.js';

export class UpstreamFormatError extends Error {
  constructor(message = 'Unexpected response from the map service') {
    super(message);
    this.name = 'UpstreamFormatError';
  }
}

export const PLACE_FILTERS: Record<Exclude<PlaceType, 'none'>, string[]> = {
  restaurant: ['["amenity"="restaurant"]'],
  sushi: ['["amenity"="restaurant"]["cuisine"~"sushi",i]'],
  cafe: ['["amenity"="cafe"]'],
  bar: ['["amenity"~"^(bar|pub)$"]'],
  park: ['["leisure"="park"]'],
  viewpoint: ['["tourism"="viewpoint"]'],
  museum: ['["tourism"="museum"]'],
  cinema: ['["amenity"="cinema"]'],
  theatre: ['["amenity"="theatre"]'],
  climbing_gym: ['["sport"="climbing"]["leisure"~"^(sports_centre|fitness_centre)$"]'],
  bowling: ['["leisure"="bowling_alley"]'],
  escape_room: ['["leisure"="escape_game"]'],
  spa: ['["leisure"="sauna"]', '["amenity"="public_bath"]', '["shop"="beauty"]["beauty"="spa"]'],
  beach: ['["natural"="beach"]'],
};

export function buildOverpassQuery(
  placeType: Exclude<PlaceType, 'none'>,
  at: LatLng,
  radiusM: number,
): string {
  const clauses = PLACE_FILTERS[placeType]
    .map((selector) => `nwr${selector}(around:${radiusM},${at.lat},${at.lng});`)
    .join('');
  return `[out:json][timeout:7];(${clauses});out center tags 200;`;
}

const isRecord = (v: unknown): v is Record<string, unknown> =>
  typeof v === 'object' && v !== null && !Array.isArray(v);

const finite = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v);

const text = (v: unknown): string | undefined => {
  if (typeof v !== 'string') return undefined;
  const t = v.trim();
  return t === '' ? undefined : t;
};

function normaliseWebsite(raw: string | undefined): string | undefined {
  if (!raw) return undefined;
  const candidate = /^[a-z][a-z0-9+.-]*:/i.test(raw) ? raw : `https://${raw}`;
  try {
    const url = new URL(candidate);
    return url.protocol === 'http:' || url.protocol === 'https:' ? candidate : undefined;
  } catch {
    return undefined;
  }
}

/**
 * Overpass answers HTTP 200 with a "runtime error" remark when a query times out or runs out of
 * memory, and the elements may then be empty or partial. That is a failure, not "no places".
 */
export function assertOverpassBody(json: unknown): asserts json is { elements: unknown[] } {
  if (!isRecord(json) || !Array.isArray(json.elements)) throw new UpstreamFormatError();
  if (typeof json.remark === 'string' && /runtime error/i.test(json.remark)) {
    throw new UpstreamFormatError('Overpass reported a runtime error');
  }
}

export function parseOverpass(json: unknown, origin: LatLng): PlaceDTO[] {
  assertOverpassBody(json);

  const seen = new Set<string>();
  const places: PlaceDTO[] = [];

  for (const el of json.elements) {
    if (!isRecord(el)) continue;
    const tags = isRecord(el.tags) ? el.tags : {};
    const name = text(tags.name);
    if (!name) continue;

    const center = isRecord(el.center) ? el.center : undefined;
    const lat = finite(el.lat) ? el.lat : center && finite(center.lat) ? center.lat : undefined;
    const lng = finite(el.lon) ? el.lon : center && finite(center.lon) ? center.lon : undefined;
    if (lat === undefined || lng === undefined) continue;

    const key = `${name.toLowerCase()}|${roundCoord(lat)}|${roundCoord(lng)}`;
    if (seen.has(key)) continue;
    seen.add(key);

    const street = [text(tags['addr:housenumber']), text(tags['addr:street'])]
      .filter(Boolean)
      .join(' ');
    const address = [street, text(tags['addr:city']), text(tags['addr:postcode'])]
      .filter(Boolean)
      .join(', ');
    const website = normaliseWebsite(text(tags.website) ?? text(tags['contact:website']));

    places.push({
      name,
      lat,
      lng,
      distanceM: Math.round(haversineM(origin, { lat, lng })),
      ...(address ? { address } : {}),
      ...(website ? { website } : {}),
    });
  }

  return places.sort((a, b) => a.distanceM - b.distanceM).slice(0, PLACES_RESULTS_MAX);
}
