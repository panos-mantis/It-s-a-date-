import type { Env } from '../config/env.js';

export function testEnv(overrides: Partial<Env> = {}): Env {
  return {
    NODE_ENV: 'test',
    PORT: 4000,
    MONGODB_URI: 'mongodb://localhost:27017/itsadate_test',
    JWT_SECRET: 't'.repeat(40),
    CORS_ORIGINS: ['http://localhost:5173'],
    TRUST_PROXY: 0,
    LOG_LEVEL: 'info',
    DNS_SERVERS: undefined,
    AUTH_RATE_LIMIT_MAX: 20,
    OVERPASS_URL: [
      'https://overpass-a.test/api/interpreter',
      'https://overpass-b.test/api/interpreter',
    ],
    NOMINATIM_URL: 'https://nominatim.test',
    OSM_USER_AGENT: 'ItsADateTest/1.0',
    PLACES_RATE_LIMIT_MAX: 30,
    CLOUDINARY_CLOUD_NAME: undefined,
    CLOUDINARY_FOLDER: 'itsadate/dev',
    ...overrides,
  };
}
