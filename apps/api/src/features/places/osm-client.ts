import type { Env } from '../../config/env.js';
import { upstreamError } from '../../lib/errors.js';

const TIMEOUT_MS = 10_000;
const NOMINATIM_GAP_MS = 1_000;

export interface OsmClient {
  overpass(query: string): Promise<unknown>;
  nominatimSearch(q: string): Promise<unknown>;
}

/** Nominatim policy: at most one request per second, across the whole process. */
let nominatimTail: Promise<void> = Promise.resolve();

function waitForNominatimTurn(): Promise<void> {
  const turn = nominatimTail;
  nominatimTail = turn.then(
    () => new Promise<void>((resolve) => setTimeout(resolve, NOMINATIM_GAP_MS)),
  );
  return turn;
}

export function createOsmClient({
  env,
  fetch: doFetch,
}: {
  env: Env;
  fetch: typeof fetch;
}): OsmClient {
  /** Any network error, timeout, non-2xx status or unparseable body becomes a 502. */
  async function send(url: string, init: RequestInit): Promise<unknown> {
    try {
      const res = await doFetch(url, {
        ...init,
        headers: { 'User-Agent': env.OSM_USER_AGENT, ...init.headers },
        signal: AbortSignal.timeout(TIMEOUT_MS),
      });
      if (!res.ok) throw new Error(`upstream status ${String(res.status)}`);
      return await res.json();
    } catch {
      throw upstreamError();
    }
  }

  return {
    overpass(query) {
      return send(env.OVERPASS_URL, {
        method: 'POST',
        headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
        body: new URLSearchParams({ data: query }).toString(),
      });
    },
    async nominatimSearch(q) {
      await waitForNominatimTurn();
      const url = `${env.NOMINATIM_URL}/search?format=jsonv2&limit=1&q=${encodeURIComponent(q)}`;
      return send(url, { method: 'GET', headers: { 'Accept-Language': 'en' } });
    },
  };
}
