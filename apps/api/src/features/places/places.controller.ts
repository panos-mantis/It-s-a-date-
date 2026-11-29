import type { RequestHandler } from 'express';
import type { PlacesQuery } from '@itsadate/shared';
import type { PlacesService } from './places.service.js';

export const placesController = (service: PlacesService) => ({
  search: (async (_req, res) => {
    const query = res.locals.validated.query as PlacesQuery;
    res.json(await service.search(query, res.locals.auth));
  }) as RequestHandler,
});
