import { describe, expect, it } from 'vitest';
import { haversineM, roundCoord } from './geo.js';

describe('roundCoord', () => {
  it('rounds to 2 decimals', () => {
    expect(roundCoord(37.98765)).toBe(37.99);
  });
  it('normalises negative zero to 0', () => {
    expect(Object.is(roundCoord(-0.004), 0)).toBe(true);
  });
});

describe('haversineM', () => {
  it('measures Syntagma to Piraeus port', () => {
    const d = haversineM({ lat: 37.9755, lng: 23.7348 }, { lat: 37.942, lng: 23.6465 });
    expect(Math.abs(d - 8600)).toBeLessThanOrEqual(150);
  });
});
