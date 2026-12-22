import type { Logger } from 'pino';
import type { Env } from '../../config/env.js';
import { AppError, upstreamError } from '../../lib/errors.js';
import { assertOverpassBody } from './overpass.js';

const NOMINATIM_TIMEOUT_MS = 10_000;
const OVERPASS_TIMEOUT_MS = 8_000;
const NOMINATIM_GAP_MS = 1_000;

export interface OsmClient {
  overpass(query: string): Promise<unknown>;
  nominatimSearch(q: string): Promise<unknown>;
}

export type NominatimGate = () => Promise<void>;

/**
 * Nominatim policy: at most one request per second. Callers queue up; the
 * first call goes straight through. The sleep and clock are injectable so
 * tests can check the spacing without waiting.
 */
export function createNominatimGate({
  gapMs = NOMINATIM_GAP_MS,
  sleep = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms)),
  now = Date.now,
}: {
  gapMs?: number;
  sleep?: (ms: number) => Promise<void>;
  now?: () => number;
} = {}): NominatimGate {
  let tail: Promise<void> = Promise.resolve();
  let last = Number.NEGATIVE_INFINITY;
  return () => {
    const turn = tail.then(async () => {
      const wait = last + gapMs - now();
      if (wait > 0) await sleep(wait);
      last = now();
    });
    tail = turn;
    return turn;
  };
}

/** One gate per process, as the OSM policy asks. */
const processGate = createNominatimGate();

export function createOsmClient({
  env,
  fetch: doFetch,
  gate = processGate,
  logger,
}: {
  env: Env;
  fetch: typeof fetch;
  gate?: NominatimGate;
  logger?: Logger;
}): OsmClient {
  /**
   * Any network error, timeout, non-2xx status, unparseable or invalid body becomes a 502. The
   * warn line names the host only: the path, query and body can hold coordinates.
   */
  async function send(
    url: string,
    init: RequestInit,
    timeoutMs: number,
    check?: (json: unknown) => void,
  ): Promise<unknown> {
    const host = new URL(url).hostname;
    try {
      const res = await doFetch(url, {
        ...init,
        headers: { 'User-Agent': env.OSM_USER_AGENT, ...init.headers },
        signal: AbortSignal.timeout(timeoutMs),
      });
      if (!res.ok) {
        logger?.warn({ host, status: res.status }, 'Map service answered with an error status');
        throw upstreamError();
      }
      const json: unknown = await res.json();
      check?.(json);
      return json;
    } catch (e) {
      if (e instanceof AppError) throw e;
      logger?.warn(
        { host, error: e instanceof Error ? e.name : 'unknown' },
        'Map service request failed',
      );
      throw upstreamError();
    }
  }

  return {
    /** Tries each Overpass server in order; the first valid answer wins. */
    async overpass(query) {
      const init = {
        method: 'POST',
        headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
        body: new URLSearchParams({ data: query }).toString(),
      };
      for (const url of env.OVERPASS_URL) {
        try {
          return await send(url, init, OVERPASS_TIMEOUT_MS, assertOverpassBody);
        } catch {
          // Already logged by send(); try the next server.
        }
      }
      throw upstreamError();
    },
    async nominatimSearch(q) {
      await gate();
      const url = `${env.NOMINATIM_URL}/search?format=jsonv2&limit=1&q=${encodeURIComponent(q)}`;
      return send(
        url,
        { method: 'GET', headers: { 'Accept-Language': 'en' } },
        NOMINATIM_TIMEOUT_MS,
      );
    },
  };
}
