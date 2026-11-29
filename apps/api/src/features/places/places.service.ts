import type { PlaceDTO, PlacesQuery } from '@itsadate/shared';
import { badRequest, upstreamError } from '../../lib/errors.js';
import { createLruCache } from '../../lib/lru-cache.js';
import type { AuthContext } from '../../types/auth.js';
import { ideasService } from '../ideas/ideas.service.js';
import { roundCoord } from './geo.js';
import type { OsmClient } from './osm-client.js';
import { UpstreamFormatError, buildOverpassQuery, parseOverpass } from './overpass.js';

const CACHE_MAX = 500;
const CACHE_TTL_MS = 60 * 60 * 1000;

export interface PlacesService {
  search(query: PlacesQuery, viewer?: AuthContext): Promise<PlaceDTO[]>;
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

  return {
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
