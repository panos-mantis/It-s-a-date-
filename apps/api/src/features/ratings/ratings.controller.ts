import type { RequestHandler } from 'express';
import { unauthorized } from '../../lib/errors.js';
import { ratingsService } from './ratings.service.js';

/** Behind requireAuth the viewer is always set; this narrows the type. */
const authedOf = (res: Parameters<RequestHandler>[1]) => {
  if (!res.locals.auth) throw unauthorized();
  return res.locals.auth;
};
const idOf = (res: Parameters<RequestHandler>[1]) =>
  (res.locals.validated.params as { id: string }).id;

export const ratingsController = {
  set: (async (_req, res) => {
    const { value } = res.locals.validated.body as { value: number };
    res.json(await ratingsService.set(idOf(res), value, authedOf(res)));
  }) as RequestHandler,

  clear: (async (_req, res) => {
    res.json(await ratingsService.clear(idOf(res), authedOf(res)));
  }) as RequestHandler,
};
