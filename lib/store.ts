import { Redis } from "@upstash/redis";

/*
 * Key-value store for the report cache and live-run limits.
 * Upstash Redis when configured (Vercel Marketplace sets UPSTASH_REDIS_REST_URL/_TOKEN, or the older
 * KV_REST_API_URL/_TOKEN), so every server instance shares it. Otherwise an in-memory map, which is
 * fine for local dev but holds per instance only.
 */

export type Store = {
  durable: boolean;
  get<T>(key: string): Promise<T | null>;
  set(key: string, value: unknown, ttlSeconds: number): Promise<void>;
  /** Increment a counter, starting its expiry when it's created. Returns the new value. */
  incr(key: string, ttlSeconds: number): Promise<number>;
};

function memoryStore(): Store {
  const data = new Map<string, { value: unknown; until: number }>();
  const live = (key: string) => {
    const hit = data.get(key);
    if (hit && hit.until < Date.now()) data.delete(key);
    return data.get(key);
  };
  return {
    durable: false,
    async get<T>(key: string) {
      return (live(key)?.value as T) ?? null;
    },
    async set(key, value, ttlSeconds) {
      data.set(key, { value, until: Date.now() + ttlSeconds * 1000 });
      if (data.size > 500) data.delete(data.keys().next().value!);
    },
    async incr(key, ttlSeconds) {
      const n = ((live(key)?.value as number) ?? 0) + 1;
      data.set(key, { value: n, until: live(key)?.until ?? Date.now() + ttlSeconds * 1000 });
      return n;
    },
  };
}

function redisStore(redis: Redis): Store {
  return {
    durable: true,
    async get<T>(key: string) {
      return (await redis.get<T>(key)) ?? null;
    },
    async set(key, value, ttlSeconds) {
      await redis.set(key, value, { ex: ttlSeconds });
    },
    async incr(key, ttlSeconds) {
      const n = await redis.incr(key);
      if (n === 1) await redis.expire(key, ttlSeconds);
      return n;
    },
  };
}

let store: Store | null = null;

export function getStore(): Store {
  if (store) return store;
  const configured =
    (process.env.UPSTASH_REDIS_REST_URL && process.env.UPSTASH_REDIS_REST_TOKEN) || (process.env.KV_REST_API_URL && process.env.KV_REST_API_TOKEN);
  if (configured) {
    store = redisStore(Redis.fromEnv());
  } else {
    if (process.env.VERCEL) console.warn("CodeSense: no Upstash Redis configured; the report cache and run limits hold per instance only.");
    store = memoryStore();
  }
  return store;
}
