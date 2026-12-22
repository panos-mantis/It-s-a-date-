import { describe, expect, it } from 'vitest';
import { createLruCache } from './lru-cache.js';

describe('createLruCache', () => {
  it('evicts least recently used past max', () => {
    const c = createLruCache<number>({ max: 2, ttlMs: 1000 });
    c.set('a', 1);
    c.set('b', 2);
    c.set('c', 3);
    expect(c.get('a')).toBeUndefined();
    expect(c.get('b')).toBe(2);
    expect(c.get('c')).toBe(3);
  });

  it('get refreshes recency', () => {
    const c = createLruCache<number>({ max: 2, ttlMs: 1000 });
    c.set('a', 1);
    c.set('b', 2);
    expect(c.get('a')).toBe(1);
    c.set('c', 3);
    expect(c.get('b')).toBeUndefined();
    expect(c.get('a')).toBe(1);
  });

  it('expires after ttl', () => {
    let t = 0;
    const c = createLruCache<number>({ max: 2, ttlMs: 1000, now: () => t });
    c.set('a', 1);
    t = 999;
    expect(c.get('a')).toBe(1);
    t = 1000;
    expect(c.get('a')).toBeUndefined();
  });
});
