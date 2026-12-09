import type {
  PlaylistApiResponse,
  SearchApiResponse,
  YouTubePlaylistMeta,
  YouTubeVideo,
} from "@/types/youtube";

export type CacheStatus = "HIT" | "MISS";

export interface CachedResult<T> {
  data: T;
  cacheStatus: CacheStatus;
}

interface CacheEntry<T> {
  value: T;
  expiresAt: number;
}

/**
 * Bounded in-memory TTL + LRU cache with in-flight request coalescing.
 * Failed loader promises are never cached.
 */
export class TtlCache<T> {
  private readonly entries = new Map<string, CacheEntry<T>>();
  private readonly inFlight = new Map<string, Promise<T>>();
  private readonly maxEntries: number;

  constructor(maxEntries = 200) {
    this.maxEntries = maxEntries;
  }

  get(key: string): T | undefined {
    const entry = this.entries.get(key);
    if (!entry) {
      return undefined;
    }

    if (Date.now() > entry.expiresAt) {
      this.entries.delete(key);
      return undefined;
    }

    // Refresh LRU order
    this.entries.delete(key);
    this.entries.set(key, entry);
    return entry.value;
  }

  set(key: string, value: T, ttlMs: number): void {
    if (ttlMs <= 0) {
      return;
    }

    if (this.entries.has(key)) {
      this.entries.delete(key);
    }

    while (this.entries.size >= this.maxEntries) {
      const oldestKey = this.entries.keys().next().value;
      if (oldestKey === undefined) {
        break;
      }
      this.entries.delete(oldestKey);
    }

    this.entries.set(key, {
      value,
      expiresAt: Date.now() + ttlMs,
    });
  }

  async getOrLoad(
    key: string,
    ttlMs: number,
    loader: () => Promise<T>
  ): Promise<CachedResult<T>> {
    const cachedValue = this.get(key);
    if (cachedValue !== undefined) {
      return { data: cachedValue, cacheStatus: "HIT" };
    }

    const activePromise = this.inFlight.get(key);
    if (activePromise) {
      const value = await activePromise;
      return { data: value, cacheStatus: "HIT" };
    }

    const loadPromise = loader();
    this.inFlight.set(key, loadPromise);

    try {
      const value = await loadPromise;
      this.set(key, value, ttlMs);
      return { data: value, cacheStatus: "MISS" };
    } finally {
      this.inFlight.delete(key);
    }
  }

  clear(): void {
    this.entries.clear();
    this.inFlight.clear();
  }
}

export function getCacheTtlMs(envVarName: string, defaultSeconds: number): number {
  const raw = process.env[envVarName]?.trim();
  if (!raw) {
    return defaultSeconds * 1000;
  }
  const parsed = Number(raw);
  if (!Number.isFinite(parsed) || parsed < 0) {
    return defaultSeconds * 1000;
  }
  return parsed * 1000;
}

interface YouTubeCacheStore {
  playlistMeta: TtlCache<YouTubePlaylistMeta>;
  playlistPage: TtlCache<PlaylistApiResponse>;
  search: TtlCache<SearchApiResponse>;
  video: TtlCache<YouTubeVideo>;
}

const globalForCaches = globalThis as typeof globalThis & {
  __streamQueueYouTubeCaches?: YouTubeCacheStore;
};

function createCacheStore(): YouTubeCacheStore {
  return {
    playlistMeta: new TtlCache<YouTubePlaylistMeta>(100),
    playlistPage: new TtlCache<PlaylistApiResponse>(200),
    search: new TtlCache<SearchApiResponse>(200),
    video: new TtlCache<YouTubeVideo>(1000),
  };
}

export function getYouTubeCaches(): YouTubeCacheStore {
  if (!globalForCaches.__streamQueueYouTubeCaches) {
    globalForCaches.__streamQueueYouTubeCaches = createCacheStore();
  }
  return globalForCaches.__streamQueueYouTubeCaches;
}

export function clearYouTubeCaches(): void {
  const caches = getYouTubeCaches();
  caches.playlistMeta.clear();
  caches.playlistPage.clear();
  caches.search.clear();
  caches.video.clear();
}
