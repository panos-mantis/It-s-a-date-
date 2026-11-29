import { Writable } from 'node:stream';
import { pino } from 'pino';
import { describe, expect, it } from 'vitest';
import request from 'supertest';
import type { GeocodeDTO } from '@itsadate/shared';
import { createApp } from '../../app.js';
import { testEnv } from '../../test/env.js';
import type { Env } from '../../config/env.js';
import { createNominatimGate } from './osm-client.js';

interface Call {
  url: string;
  init?: RequestInit;
  at: number;
}

/** A fake clock: sleeping advances it instantly, so nothing really waits. */
function fakeClock() {
  let t = 1_000_000;
  return {
    now: () => t,
    sleep: (ms: number) => {
      t += ms;
      return Promise.resolve();
    },
  };
}

function setup(
  opts: {
    env?: Partial<Env>;
    respond?: (call: Call) => Response | Promise<Response>;
  } = {},
) {
  const clock = fakeClock();
  const calls: Call[] = [];
  const fn = (async (input: string | URL | Request, init?: RequestInit) => {
    const call = { url: typeof input === 'string' ? input : '', init, at: clock.now() };
    calls.push(call);
    if (opts.respond) return opts.respond(call);
    return new Response(
      JSON.stringify([{ lat: '37.9838096', lon: '23.7275388', display_name: 'Athens, Greece' }]),
      { status: 200 },
    );
  }) as typeof fetch;
  const app = createApp({
    env: testEnv(opts.env),
    fetch: fn,
    nominatimGate: createNominatimGate(clock),
  });
  return { app, calls };
}

describe('GET /places/geocode', () => {
  it('returns the first match, rounded', async () => {
    const { app, calls } = setup();
    const res = await request(app).get('/api/v1/places/geocode?q=Athens');
    expect(res.status).toBe(200);
    expect(res.body as GeocodeDTO).toEqual({ lat: 37.98, lng: 23.73, label: 'Athens, Greece' });
    expect(calls[0]!.url).toContain('/search?format=jsonv2&limit=1&q=Athens');
    expect(new Headers(calls[0]!.init?.headers).get('accept-language')).toBe('en');
  });

  it('404 when Nominatim returns [], and the miss is cached', async () => {
    const { app, calls } = setup({
      respond: () => new Response('[]', { status: 200 }),
    });
    const a = await request(app).get('/api/v1/places/geocode?q=Nowhereville');
    expect(a.status).toBe(404);
    expect((a.body as { error: { code: string; message: string } }).error).toMatchObject({
      code: 'NOT_FOUND',
      message: "We couldn't find that place",
    });
    const b = await request(app).get('/api/v1/places/geocode?q=Nowhereville');
    expect(b.status).toBe(404);
    expect(calls).toHaveLength(1);
  });

  it('caches case-insensitively', async () => {
    const { app, calls } = setup();
    await request(app).get('/api/v1/places/geocode?q=Athens');
    const res = await request(app).get('/api/v1/places/geocode?q=athens');
    expect(res.status).toBe(200);
    expect(calls).toHaveLength(1);
  });

  it('spaces Nominatim calls by 1 s', async () => {
    const { app, calls } = setup();
    await request(app).get('/api/v1/places/geocode?q=Athens');
    await request(app).get('/api/v1/places/geocode?q=Patras');
    expect(calls).toHaveLength(2);
    expect(calls[1]!.at - calls[0]!.at).toBeGreaterThanOrEqual(1000);
  });

  it('502 on upstream failure, and failures are not cached', async () => {
    let fail = true;
    const { app, calls } = setup({
      respond: () =>
        fail
          ? new Response('nope', { status: 500 })
          : new Response(JSON.stringify([{ lat: '1', lon: '2', display_name: 'X' }]), {
              status: 200,
            }),
    });
    const a = await request(app).get('/api/v1/places/geocode?q=Athens');
    expect(a.status).toBe(502);
    expect((a.body as { error: { code: string } }).error.code).toBe('UPSTREAM');
    fail = false;
    const b = await request(app).get('/api/v1/places/geocode?q=Athens');
    expect(b.status).toBe(200);
    expect(calls).toHaveLength(2);
  });

  it('502 on a malformed Nominatim row', async () => {
    const { app } = setup({
      respond: () =>
        new Response(JSON.stringify([{ lat: 'abc', display_name: 'X' }]), { status: 200 }),
    });
    expect((await request(app).get('/api/v1/places/geocode?q=Athens')).status).toBe(502);
  });

  it('422 for q of 1 character', async () => {
    const { app, calls } = setup();
    const res = await request(app).get('/api/v1/places/geocode?q=a');
    expect(res.status).toBe(422);
    expect(calls).toHaveLength(0);
  });

  it('shares the places rate limit', async () => {
    const { app } = setup({ env: { PLACES_RATE_LIMIT_MAX: 2 } });
    await request(app).get('/api/v1/places/geocode?q=Athens');
    await request(app).get('/api/v1/places/geocode?q=Athens');
    const res = await request(app).get('/api/v1/places/geocode?q=Athens');
    expect(res.status).toBe(429);
  });
});

describe('createNominatimGate', () => {
  it('does not wait for the first call and spaces later ones', async () => {
    const clock = fakeClock();
    const start = clock.now();
    const gate = createNominatimGate(clock);
    await gate();
    expect(clock.now()).toBe(start);
    await gate();
    expect(clock.now() - start).toBe(1000);
  });

  it('serialises concurrent callers', async () => {
    const clock = fakeClock();
    const start = clock.now();
    const gate = createNominatimGate(clock);
    const times: number[] = [];
    await Promise.all([1, 2, 3].map(() => gate().then(() => times.push(clock.now() - start))));
    expect(times).toEqual([0, 1000, 2000]);
  });
});

describe('upstream failure logging', () => {
  it('logs the status at warn level without the query', async () => {
    const lines: string[] = [];
    const logger = pino(
      { level: 'warn' },
      new Writable({
        write(chunk: Buffer, _enc, cb) {
          lines.push(chunk.toString());
          cb();
        },
      }),
    );
    const app = createApp({
      env: testEnv(),
      logger,
      fetch: () => Promise.resolve(new Response('x', { status: 503 })),
      nominatimGate: createNominatimGate(fakeClock()),
    });
    await request(app).get('/api/v1/places/geocode?q=SecretStreet');
    const log = lines.join('');
    expect(log).toContain('"status":503');
    expect(log).not.toContain('SecretStreet');
  });
});
