import { describe, expect, it } from 'vitest';
import { PLACES_RESULTS_MAX } from '@itsadate/shared';
import { UpstreamFormatError, buildOverpassQuery, parseOverpass } from './overpass.js';

const origin = { lat: 37.75, lng: -122.42 };

describe('buildOverpassQuery', () => {
  it('spa unions three selectors around the point', () => {
    expect(buildOverpassQuery('spa', origin, 3000)).toBe(
      '[out:json][timeout:7];(' +
        'nwr["leisure"="sauna"](around:3000,37.75,-122.42);' +
        'nwr["amenity"="public_bath"](around:3000,37.75,-122.42);' +
        'nwr["shop"="beauty"]["beauty"="spa"](around:3000,37.75,-122.42);' +
        ');out center tags 200;',
    );
  });
});

describe('parseOverpass', () => {
  const node = (name: string | undefined, lat: number, lng: number, tags = {}) => ({
    type: 'node',
    lat,
    lon: lng,
    tags: { ...(name ? { name } : {}), ...tags },
  });

  it('drops unnamed and coordinate-less elements, uses center for ways', () => {
    const out = parseOverpass(
      {
        elements: [
          node(undefined, 37.751, -122.42),
          { type: 'node', tags: { name: 'No coords' } },
          { type: 'way', center: { lat: 37.76, lon: -122.42 }, tags: { name: 'Way Park' } },
          node('Plain', 37.751, -122.42),
        ],
      },
      origin,
    );
    expect(out.map((p) => p.name)).toEqual(['Plain', 'Way Park']);
    expect(out[1]).toMatchObject({ lat: 37.76, lng: -122.42 });
    expect(Number.isInteger(out[0]!.distanceM)).toBe(true);
  });

  it('builds the address, omits it when empty', () => {
    const [a, b, c] = parseOverpass(
      {
        elements: [
          node('A', 37.751, -122.42, {
            'addr:housenumber': '5',
            'addr:street': 'Main St',
            'addr:city': 'SF',
            'addr:postcode': '94110',
          }),
          node('B', 37.752, -122.42, { 'addr:city': 'SF' }),
          node('C', 37.753, -122.42),
        ],
      },
      origin,
    );
    expect(a!.address).toBe('5 Main St, SF, 94110');
    expect(b!.address).toBe('SF');
    expect(c).not.toHaveProperty('address');
    expect(JSON.stringify(c)).not.toContain('undefined');
  });

  it('normalises websites', () => {
    const w = (website: string, name: string, extra = {}) =>
      node(name, 37.751, -122.42, { website, ...extra });
    const out = parseOverpass(
      {
        elements: [
          w('example.org', 'A'),
          w('javascript:alert(1)', 'B'),
          w('ftp://x', 'C'),
          node('D', 37.752, -122.42, { 'contact:website': 'http://d.example' }),
        ],
      },
      origin,
    );
    const by = Object.fromEntries(out.map((p) => [p.name, p.website]));
    expect(by.A).toBe('https://example.org');
    expect(by.B).toBeUndefined();
    expect(by.C).toBeUndefined();
    expect(by.D).toBe('http://d.example');
    expect(out.find((p) => p.name === 'B')).not.toHaveProperty('website');
  });

  it('sorts by distance and caps at 20', () => {
    const elements = Array.from({ length: 25 }, (_, i) =>
      node(`P${i}`, 37.75 + ((i * 7) % 25) * 0.001, -122.42),
    );
    const out = parseOverpass({ elements }, origin);
    expect(out).toHaveLength(PLACES_RESULTS_MAX);
    for (let i = 1; i < out.length; i++) {
      expect(out[i]!.distanceM).toBeGreaterThanOrEqual(out[i - 1]!.distanceM);
    }
  });

  it('dedupes the same name at the same rounded spot', () => {
    const out = parseOverpass(
      {
        elements: [
          node('Dup', 37.7501, -122.42),
          node('dup ', 37.7502, -122.42),
          node('Dup', 37.8, -122.42),
        ],
      },
      origin,
    );
    expect(out).toHaveLength(2);
  });

  it('throws UpstreamFormatError on { }', () => {
    expect(() => parseOverpass({}, origin)).toThrow(UpstreamFormatError);
    expect(() => parseOverpass(null, origin)).toThrow(UpstreamFormatError);
  });

  it('throws UpstreamFormatError on a 200 body with a runtime-error remark', () => {
    const remark = 'runtime error: Query timed out in "query" at line 1 after 8 seconds.';
    expect(() => parseOverpass({ elements: [], remark }, origin)).toThrow(UpstreamFormatError);
    expect(() =>
      parseOverpass({ elements: [{ lat: 1, lon: 1, tags: { name: 'X' } }], remark }, origin),
    ).toThrow(UpstreamFormatError);
    expect(parseOverpass({ elements: [], remark: 'something harmless' }, origin)).toEqual([]);
  });
});
