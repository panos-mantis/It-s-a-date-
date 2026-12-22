import { Router } from 'express';
import { geocodeQuerySchema, placesQuerySchema } from '@itsadate/shared';
import type { Env } from '../../config/env.js';
import { optionalAuth } from '../../middleware/auth.js';
import { placesRateLimit } from '../../middleware/rate-limit.js';
import { validate } from '../../middleware/validate.js';
import { placesController } from './places.controller.js';
import type { PlacesService } from './places.service.js';

export function placesRoutes(env: Env, service: PlacesService): Router {
  const router = Router();
  const c = placesController(service);
  // One limiter for every places route (search and geocode), counted per IP.
  router.use(placesRateLimit(env));
  router.get('/', optionalAuth(env), validate({ query: placesQuerySchema }), c.search);
  router.get('/geocode', validate({ query: geocodeQuerySchema }), c.geocode);
  return router;
}
