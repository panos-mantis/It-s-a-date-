import { Router } from 'express';
import { idParamsSchema, ideaCreateSchema, ideaQuerySchema, ratingSchema } from '@itsadate/shared';
import type { Env } from '../../config/env.js';
import { optionalAuth, requireAuth } from '../../middleware/auth.js';
import { validate } from '../../middleware/validate.js';
import { savesController as s } from '../saves/saves.controller.js';
import { ratingsController as r } from '../ratings/ratings.controller.js';
import { ideasController as c } from './ideas.controller.js';

export function ideasRoutes(env: Env): Router {
  const router = Router();
  router.get('/', optionalAuth(env), validate({ query: ideaQuerySchema }), c.list);
  router.post('/', requireAuth(env), validate({ body: ideaCreateSchema }), c.create(env));
  router.get('/:id', optionalAuth(env), validate({ params: idParamsSchema }), c.get);
  router.put(
    '/:id/rating',
    requireAuth(env),
    validate({ params: idParamsSchema, body: ratingSchema }),
    r.set,
  );
  router.delete('/:id/rating', requireAuth(env), validate({ params: idParamsSchema }), r.clear);
  router.put('/:id/save', requireAuth(env), validate({ params: idParamsSchema }), s.save);
  router.delete('/:id/save', requireAuth(env), validate({ params: idParamsSchema }), s.unsave);
  return router;
}
