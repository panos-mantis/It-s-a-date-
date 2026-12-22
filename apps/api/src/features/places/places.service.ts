import type { GeocodeDTO, PlaceDTO, PlacesQuery } from '@itsadate/shared';
import { badRequest, notFound, upstreamError } from '../../lib/errors.js';
import { createLruCache } from '../../lib/lru-cache.js';
import type { AuthContext } from '../../types/auth.js';
import { ideasService } from '../ideas/ideas.service.js';
import { roundCoord } from './geo.js';
import type { OsmClient } from './osm-client.js';
import { UpstreamFormatError, buildOverpassQuery, parseOverpass } from './overpass.js';

const CACHE_MAX = 500;
const CACHE_TTL_MS = 60 * 60 * 1000;

const GEOCODE_MISS = "We couldn't find that place";

export interface PlacesService {
  search(query: PlacesQuery, viewer?: AuthContext): Promise<PlaceDTO[]>;
  geocode(q: string): Promise<GeocodeDTO>;
}

export function createPlacesService({
  osm,
  now,
}: {
  osm: OsmClient;
  now?: () => number;
}): PlacesService {
  // One cache per service (so per app instance). Only successes are stored.
  const placesCache = createLruCache<PlaceDTO[]>({ max: CACHE_MAX, ttlMs: CACHE_TTL_MS, now });

  // Geocode misses are cached too (as null); failures never are.
  const geocodeCache = createLruCache<GeocodeDTO | null>({
    max: CACHE_MAX,
    ttlMs: CACHE_TTL_MS,
    now,
  });

  return {
    async geocode(q) {
      const key = q.toLowerCase();
      const cached = geocodeCache.get(key);
      if (cached === null) throw notFound(GEOCODE_MISS);
      if (cached) return cached;

      const json = await osm.nominatimSearch(q);
      if (!Array.isArray(json)) throw upstreamError();
      if (json.length === 0) {
        geocodeCache.set(key, null);
        throw notFound(GEOCODE_MISS);
      }
      const row = json[0] as { lat?: unknown; lon?: unknown; display_name?: unknown };
      const lat = Number(row.lat);
      const lng = Number(row.lon);
      if (
        typeof row.lat !== 'string' ||
        typeof row.lon !== 'string' ||
        typeof row.display_name !== 'string' ||
        !Number.isFinite(lat) ||
        !Number.isFinite(lng)
      ) {
        throw upstreamError();
      }
      const result = { lat: roundCoord(lat), lng: roundCoord(lng), label: row.display_name };
      geocodeCache.set(key, result);
      return result;
    },

    async search(query, viewer) {
      const idea = await ideasService.getVisible(query.ideaId, viewer);
      if (idea.placeType === 'none') throw badRequest("This idea doesn't need a place");

      // Exact coordinates never go past this point: query, cache key and distances use the cell.
      const origin = { lat: roundCoord(query.lat), lng: roundCoord(query.lng) };
      const key = `${idea.placeType}|${String(origin.lat)}|${String(origin.lng)}|${String(query.radius)}`;
      const hit = placesCache.get(key);
      if (hit) return hit;

      const json = await osm.overpass(buildOverpassQuery(idea.placeType, origin, query.radius));
      let places: PlaceDTO[];
      try {
        places = parseOverpass(json, origin);
      } catch (e) {
        if (e instanceof UpstreamFormatError) throw upstreamError();
        throw e;
      }
      placesCache.set(key, places);
      return places;
    },
  };
}
