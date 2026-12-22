import type { RequestHandler } from 'express';
import type { GeocodeQuery, PlacesQuery } from '@itsadate/shared';
import type { PlacesService } from './places.service.js';

export const placesController = (service: PlacesService) => ({
  search: (async (_req, res) => {
    const query = res.locals.validated.query as PlacesQuery;
    res.json(await service.search(query, res.locals.auth));
  }) as RequestHandler,
  geocode: (async (_req, res) => {
    const { q } = res.locals.validated.query as GeocodeQuery;
    res.json(await service.geocode(q));
  }) as RequestHandler,
});
