import type { RequestHandler } from 'express';
import { unauthorized } from '../../lib/errors.js';
import { savesService } from './saves.service.js';

/** Behind requireAuth the viewer is always set; this narrows the type. */
const authedOf = (res: Parameters<RequestHandler>[1]) => {
  if (!res.locals.auth) throw unauthorized();
  return res.locals.auth;
};
const idOf = (res: Parameters<RequestHandler>[1]) =>
  (res.locals.validated.params as { id: string }).id;

export const savesController = {
  save: (async (_req, res) => {
    res.json(await savesService.save(idOf(res), authedOf(res)));
  }) as RequestHandler,

  unsave: (async (_req, res) => {
    res.json(await savesService.unsave(idOf(res), authedOf(res)));
  }) as RequestHandler,

  listSaved: (async (_req, res) => {
    const page = res.locals.validated.query as { page: number; pageSize: number };
    res.json(await savesService.listSaved(page, authedOf(res)));
  }) as RequestHandler,
};
