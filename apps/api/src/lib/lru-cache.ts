export interface LruCache<V> {
  get(key: string): V | undefined;
  set(key: string, value: V): void;
}

/** Small in-memory LRU with a TTL. A Map keeps insertion order, oldest first. */
export function createLruCache<V>({
  max,
  ttlMs,
  now = Date.now,
}: {
  max: number;
  ttlMs: number;
  now?: () => number;
}): LruCache<V> {
  const store = new Map<string, { value: V; expiresAt: number }>();

  return {
    get(key) {
      const entry = store.get(key);
      if (!entry) return undefined;
      store.delete(key);
      if (entry.expiresAt <= now()) return undefined;
      store.set(key, entry);
      return entry.value;
    },
    set(key, value) {
      store.delete(key);
      store.set(key, { value, expiresAt: now() + ttlMs });
      while (store.size > max) {
        const oldest = store.keys().next().value;
        if (oldest === undefined) break;
        store.delete(oldest);
      }
    },
  };
}
