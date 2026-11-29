interface CacheEntry<T> {
  data: T;
  updatedAt: number;
}

const store = new Map<string, CacheEntry<unknown>>();
const keyListeners = new Map<string, Set<() => void>>();

function notifyKey(key: string): void {
  const subs = keyListeners.get(key);
  if (!subs) {
    return;
  }
  for (const listener of subs) {
    listener();
  }
}

export function getCachedData<T>(key: string): T | undefined {
  const entry = store.get(key);
  return entry ? (entry.data as T) : undefined;
}

export function isCacheFresh(key: string, maxAgeMs: number): boolean {
  const entry = store.get(key);
  if (!entry) {
    return false;
  }
  return Date.now() - entry.updatedAt <= maxAgeMs;
}

export function setCachedData<T>(key: string, data: T): void {
  store.set(key, { data, updatedAt: Date.now() });
  notifyKey(key);
}

export function invalidateCache(prefix?: string): void {
  if (!prefix) {
    const keys = Array.from(store.keys());
    store.clear();
    for (const key of keys) {
      notifyKey(key);
    }
    return;
  }
  for (const key of Array.from(store.keys())) {
    if (key === prefix || key.startsWith(prefix)) {
      store.delete(key);
      notifyKey(key);
    }
  }
}

export function subscribeCache(key: string, listener: () => void): () => void {
  let subs = keyListeners.get(key);
  if (!subs) {
    subs = new Set<() => void>();
    keyListeners.set(key, subs);
  }
  subs.add(listener);
  return () => {
    const current = keyListeners.get(key);
    if (!current) {
      return;
    }
    current.delete(listener);
    if (current.size === 0) {
      keyListeners.delete(key);
    }
  };
}
