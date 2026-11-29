import { randomUUID } from 'node:crypto';
import cookieParser from 'cookie-parser';
import cors from 'cors';
import express, { Router, type Express } from 'express';
import helmet from 'helmet';
import { pinoHttp, stdSerializers } from 'pino-http';
import type { Logger } from 'pino';
import type { ApiErrorBody } from '@itsadate/shared';
import type { Env } from './config/env.js';
import { createLogger } from './lib/logger.js';
import { authRoutes } from './features/auth/auth.routes.js';
import { adminRoutes } from './features/admin/admin.routes.js';
import { tagsRoutes } from './features/tags/tags.routes.js';
import { ideasRoutes } from './features/ideas/ideas.routes.js';
import { meRoutes } from './features/me/me.routes.js';
import { placesRoutes } from './features/places/places.routes.js';
import { createPlacesService } from './features/places/places.service.js';
import { createOsmClient, type NominatimGate } from './features/places/osm-client.js';
import { errorHandler } from './middleware/error.js';

export interface AppDeps {
  env: Env;
  logger?: Logger;
  /** Test seam for the Nominatim 1 s spacing; defaults to the process-wide gate. */
  nominatimGate?: NominatimGate;
  /** Test hook: replaces global fetch for calls to OpenStreetMap services. */
  fetch?: typeof fetch;
  /** Test-only hook: mounted on /api/v1 before the 404. */
  extraRoutes?: (router: Router) => void;
}

const PLACES_PATH = '/api/v1/places';

/** Places requests carry exact coordinates in the query, so logs keep only the path. */
function stripPlacesQuery<T extends { url?: string }>(serialized: T): T {
  const url = serialized.url;
  if (typeof url !== 'string') return serialized;
  const path = url.split('?')[0] ?? url;
  if (!path.startsWith(PLACES_PATH)) return serialized;
  const rest: T & { query?: unknown } = { ...serialized, url: path };
  delete rest.query;
  return rest;
}

const REQUEST_ID = /^[\w-]{1,64}$/;

export function createApp(deps: AppDeps): Express {
  const { env } = deps;
  const logger = deps.logger ?? createLogger(env);
  const osm = createOsmClient({
    env,
    fetch: deps.fetch ?? fetch,
    gate: deps.nominatimGate,
    logger,
  });
  const app = express();

  app.set('trust proxy', env.TRUST_PROXY);
  app.use(helmet());
  app.use(cors({ origin: env.CORS_ORIGINS, credentials: true }));
  app.use(
    pinoHttp({
      logger,
      serializers: {
        req: (req: Parameters<typeof stdSerializers.req>[0]) =>
          stripPlacesQuery(stdSerializers.req(req)),
      },
      genReqId: (req, res) => {
        const incoming = req.headers['x-request-id'];
        const id =
          typeof incoming === 'string' && REQUEST_ID.test(incoming) ? incoming : randomUUID();
        res.setHeader('x-request-id', id);
        return id;
      },
    }),
  );
  app.use((_req, res, next) => {
    res.locals.validated = {};
    next();
  });
  app.use(express.json({ limit: '100kb' }));
  app.use(cookieParser());

  app.get('/healthz', (_req, res) => {
    res.json({ status: 'ok' });
  });

  const v1 = Router();
  // Later tasks add one line each here.
  v1.use('/auth', authRoutes(env));
  v1.use('/tags', tagsRoutes());
  v1.use('/ideas', ideasRoutes(env));
  v1.use('/places', placesRoutes(env, createPlacesService({ osm })));
  v1.use('/me', meRoutes(env));
  v1.use('/admin', adminRoutes(env));
  deps.extraRoutes?.(v1);
  app.use('/api/v1', v1);

  app.use((_req, res) => {
    const body: ApiErrorBody = { error: { code: 'NOT_FOUND', message: 'Route not found' } };
    res.status(404).json(body);
  });

  app.use(errorHandler);

  return app;
}
