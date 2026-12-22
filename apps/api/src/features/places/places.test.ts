import { Writable } from 'node:stream';
import { Types } from 'mongoose';
import { pino } from 'pino';
import request from 'supertest';
import type { PlaceDTO } from '@itsadate/shared';
import { describe, expect, it } from 'vitest';
import { createApp } from '../../app.js';
import type { Env } from '../../config/env.js';
import { createTestUser } from '../../test/auth.js';
import { useTestDb } from '../../test/db.js';
import { testEnv } from '../../test/env.js';
import { createTestIdea } from '../../test/factories.js';

useTestDb();

const OVERPASS_JSON = {
  elements: [
    { type: 'node', lat: 37.99, lon: 23.75, tags: { name: 'Far Park' } },
    { type: 'node', lat: 37.981, lon: 23.72, tags: { name: 'Near Park' } },
  ],
};

interface Call {
  url: string;
  init?: RequestInit;
}

function makeFetch(respond?: (call: Call) => Response | Promise<Response>) {
  const calls: Call[] = [];
  const fn = (async (input: string | URL | Request, init?: RequestInit) => {
    const call = { url: typeof input === 'string' ? input : '', init };
    calls.push(call);
    if (respond) return respond(call);
    return new Response(JSON.stringify(OVERPASS_JSON), { status: 200 });
  }) as typeof fetch;
  return { fn, calls };
}

function setup(opts: { env?: Partial<Env>; fetch?: ReturnType<typeof makeFetch> } = {}) {
  const f = opts.fetch ?? makeFetch();
  const app = createApp({ env: testEnv(opts.env), fetch: f.fn });
  return { app, calls: f.calls };
}

const query = (id: unknown, extra = '') =>
  `/api/v1/places?ideaId=${String(id)}&lat=37.987654&lng=23.721234${extra}`;

async function ideaOf(placeType = 'park', overrides: Record<string, unknown> = {}) {
  const creator = await createTestUser();
  const idea = await createTestIdea({
    creator: creator.user._id,
    placeType: placeType as 'park',
    ...overrides,
  });
  return { creator, idea };
}

describe('GET /places', () => {
  it('returns places nearest first', async () => {
    const { idea } = await ideaOf();
    const { app } = setup();
    const res = await request(app).get(query(idea._id));
    expect(res.status).toBe(200);
    const body = res.body as PlaceDTO[];
    expect(body.map((p) => p.name)).toEqual(['Near Park', 'Far Park']);
    expect(body[0]!.distanceM).toBeLessThan(body[1]!.distanceM);
  });

  it('sends rounded coordinates upstream', async () => {
    const { idea } = await ideaOf();
    const { app, calls } = setup();
    await request(app).get(query(idea._id));
    expect(calls).toHaveLength(1);
    const body = calls[0]!.init?.body as string;
    expect(decodeURIComponent(body)).toContain('37.99');
    expect(body).not.toContain('37.987');
    expect(body).not.toContain('23.721');
  });

  it('sends the User-Agent', async () => {
    const { idea } = await ideaOf();
    const { app, calls } = setup({ env: { OSM_USER_AGENT: 'TestAgent/9 (+https://x.test)' } });
    await request(app).get(query(idea._id));
    expect(new Headers(calls[0]!.init?.headers).get('user-agent')).toBe(
      'TestAgent/9 (+https://x.test)',
    );
    expect(calls[0]!.init?.method).toBe('POST');
    expect(calls[0]!.init?.signal).toBeDefined();
  });

  it('caches by place type and rounded cell', async () => {
    const a = await ideaOf('park');
    const b = await ideaOf('park');
    const { app, calls } = setup();
    expect((await request(app).get(query(a.idea._id))).status).toBe(200);
    const near = `/api/v1/places?ideaId=${String(b.idea._id)}&lat=37.9901&lng=23.7199`;
    expect((await request(app).get(near)).status).toBe(200);
    expect(calls).toHaveLength(1);
    await request(app).get(query(a.idea._id, '&radius=5000'));
    expect(calls).toHaveLength(2);
  });

  it('502 UPSTREAM on timeout, 500, 429 and bad JSON, and the next request retries upstream', async () => {
    const { idea } = await ideaOf();
    const failures: (() => Response)[] = [
      () => {
        throw new DOMException('timed out', 'TimeoutError');
      },
      () => new Response('boom', { status: 500 }),
      () => new Response('slow down', { status: 429 }),
      () => new Response('<html>not json</html>', { status: 200 }),
      () => new Response(JSON.stringify({ nope: true }), { status: 200 }),
    ];
    for (const failure of failures) {
      // Every server fails on the first request (2 calls), then recovers.
      let n = 0;
      const f = makeFetch(() => {
        n += 1;
        return n <= 2 ? failure() : new Response(JSON.stringify(OVERPASS_JSON), { status: 200 });
      });
      const { app } = setup({ fetch: f });
      const bad = await request(app).get(query(idea._id));
      expect(bad.status).toBe(502);
      expect(bad.body).toEqual({
        error: { code: 'UPSTREAM', message: "We couldn't reach the map service" },
      });
      expect(f.calls).toHaveLength(2);
      const ok = await request(app).get(query(idea._id));
      expect(ok.status).toBe(200);
      expect(f.calls).toHaveLength(3);
    }
  });

  const RUNTIME_ERROR = {
    elements: [],
    remark: 'runtime error: Query timed out in "query" at line 1 after 8 seconds.',
  };

  it('502 on a 200 runtime-error remark from every server, and it is not cached', async () => {
    const { idea } = await ideaOf();
    let failing = true;
    const f = makeFetch(() =>
      failing
        ? new Response(JSON.stringify(RUNTIME_ERROR), { status: 200 })
        : new Response(JSON.stringify(OVERPASS_JSON), { status: 200 }),
    );
    const { app } = setup({ fetch: f });
    const bad = await request(app).get(query(idea._id));
    expect(bad.status).toBe(502);
    expect(bad.body).toEqual({
      error: { code: 'UPSTREAM', message: "We couldn't reach the map service" },
    });
    expect(f.calls).toHaveLength(2);
    failing = false;
    const ok = await request(app).get(query(idea._id));
    expect(ok.status).toBe(200);
    expect(f.calls).toHaveLength(3);
  });

  describe('Overpass fallback list', () => {
    const A = 'https://overpass-a.test/api/interpreter';
    const B = 'https://overpass-b.test/api/interpreter';

    const failures: [string, () => Response][] = [
      [
        'timeout',
        () => {
          throw new DOMException('timed out', 'TimeoutError');
        },
      ],
      ['200 with a runtime-error remark', () => new Response(JSON.stringify(RUNTIME_ERROR))],
      ['429', () => new Response('slow down', { status: 429 })],
    ];

    for (const [label, failure] of failures) {
      it(`falls back to the next server after: ${label}, and caches its places`, async () => {
        const { idea } = await ideaOf();
        const f = makeFetch((call) =>
          call.url === A ? failure() : new Response(JSON.stringify(OVERPASS_JSON)),
        );
        const { app } = setup({
          fetch: f,
          env: { OSM_USER_AGENT: 'TestAgent/9 (+https://x.test)' },
        });
        const res = await request(app).get(query(idea._id));
        expect(res.status).toBe(200);
        expect((res.body as PlaceDTO[]).map((p) => p.name)).toEqual(['Near Park', 'Far Park']);
        expect(f.calls.map((c) => c.url)).toEqual([A, B]);
        expect(f.calls[1]!.init?.body).toBe(f.calls[0]!.init?.body);
        expect(f.calls[1]!.init?.method).toBe('POST');
        expect(new Headers(f.calls[1]!.init?.headers).get('user-agent')).toBe(
          'TestAgent/9 (+https://x.test)',
        );
        expect(f.calls[1]!.init?.signal).toBeDefined();
        await request(app).get(query(idea._id));
        expect(f.calls).toHaveLength(2);
      });
    }

    it('never calls the second server when the first answers', async () => {
      const { idea } = await ideaOf();
      const { app, calls } = setup();
      expect((await request(app).get(query(idea._id))).status).toBe(200);
      expect(calls.map((c) => c.url)).toEqual([A]);
    });

    it('502 and nothing cached when every server fails', async () => {
      const { idea } = await ideaOf();
      const f = makeFetch(() => new Response('boom', { status: 500 }));
      const { app } = setup({ fetch: f });
      expect((await request(app).get(query(idea._id))).status).toBe(502);
      expect((await request(app).get(query(idea._id))).status).toBe(502);
      expect(f.calls.map((c) => c.url)).toEqual([A, B, A, B]);
    });

    it('warns once per failed server with its hostname only', async () => {
      const { idea } = await ideaOf();
      const lines: string[] = [];
      const stream = new Writable({
        write(chunk: Buffer, _enc, cb) {
          lines.push(chunk.toString());
          cb();
        },
      });
      const logger = pino({ level: 'warn' }, stream);
      const f = makeFetch(() => new Response('boom', { status: 503 }));
      const app = createApp({ env: testEnv(), fetch: f.fn, logger });
      expect((await request(app).get(query(idea._id))).status).toBe(502);
      const warns = lines.join('').trim().split('\n');
      expect(warns).toHaveLength(2);
      expect(warns[0]).toContain('overpass-a.test');
      expect(warns[1]).toContain('overpass-b.test');
      expect(warns.join('')).toContain('503');
      expect(warns.join('')).not.toContain('/api/interpreter');
      expect(warns.join('')).not.toContain('37.99');
    });
  });

  it('400 for a placeType none idea', async () => {
    const { idea } = await ideaOf('none');
    const { app, calls } = setup();
    const res = await request(app).get(query(idea._id));
    expect(res.status).toBe(400);
    expect(res.body).toEqual({
      error: { code: 'BAD_REQUEST', message: "This idea doesn't need a place" },
    });
    expect(calls).toHaveLength(0);
  });

  it('404 for a pending idea to a stranger, 200 for its creator', async () => {
    const { idea, creator } = await ideaOf('park', { status: 'pending' });
    const { app } = setup();
    const stranger = await createTestUser();
    expect((await request(app).get(query(idea._id))).status).toBe(404);
    const other = await request(app).get(query(idea._id)).set('Cookie', stranger.cookie);
    expect(other.status).toBe(404);
    expect((other.body as { error: { message: string } }).error.message).toBe('Idea not found');
    const own = await request(app).get(query(idea._id)).set('Cookie', creator.cookie);
    expect(own.status).toBe(200);
  });

  it('422 for lat 91, radius 100 and a missing ideaId', async () => {
    const { idea } = await ideaOf();
    const { app } = setup();
    const id = String(idea._id);
    expect((await request(app).get(`/api/v1/places?ideaId=${id}&lat=91&lng=0`)).status).toBe(422);
    expect(
      (await request(app).get(`/api/v1/places?ideaId=${id}&lat=1&lng=0&radius=100`)).status,
    ).toBe(422);
    expect((await request(app).get('/api/v1/places?lat=1&lng=0')).status).toBe(422);
  });

  it('404 for an unknown idea', async () => {
    const { app } = setup();
    const res = await request(app).get(query(new Types.ObjectId()));
    expect(res.status).toBe(404);
  });

  it('429 after PLACES_RATE_LIMIT_MAX requests', async () => {
    const { idea } = await ideaOf();
    const { app } = setup({ env: { PLACES_RATE_LIMIT_MAX: 2 } });
    expect((await request(app).get(query(idea._id))).status).toBe(200);
    expect((await request(app).get(query(idea._id))).status).toBe(200);
    const res = await request(app).get(query(idea._id));
    expect(res.status).toBe(429);
    expect(res.body).toEqual({
      error: { code: 'RATE_LIMITED', message: 'Too many searches. Try again in a minute.' },
    });
  });

  it('the request log has no coordinates', async () => {
    const { idea } = await ideaOf();
    const lines: string[] = [];
    const stream = new Writable({
      write(chunk: Buffer, _enc, cb) {
        lines.push(chunk.toString());
        cb();
      },
    });
    const logger = pino({ level: 'info' }, stream);
    const f = makeFetch();
    const app = createApp({ env: testEnv(), fetch: f.fn, logger });
    const res = await request(app).get(query(idea._id));
    expect(res.status).toBe(200);
    await new Promise((r) => setTimeout(r, 20));
    const log = lines.join('');
    expect(log).toContain('/api/v1/places');
    expect(log).not.toContain('37.98');
    expect(log).not.toContain('23.72');
    // The query is stripped but the client address survives the custom serializer.
    const entry = lines
      .map((l) => JSON.parse(l) as { req?: { url?: string; remoteAddress?: string } })
      .find((l) => l.req?.url?.startsWith('/api/v1/places'));
    expect(entry?.req?.url).toBe('/api/v1/places');
    expect(entry?.req?.remoteAddress).toBeTruthy();
  });
});
