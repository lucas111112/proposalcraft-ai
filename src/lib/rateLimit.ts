import { Redis } from "@upstash/redis";

type RateLimitBucket = {
  count: number;
  resetAt: number;
};

export type RateLimitResult = {
  allowed: boolean;
  retryAfterSeconds: number;
  remaining: number;
  limit: number;
};

type RateLimitOptions = {
  windowMs: number;
  limit: number;
  prefix?: string;
};

const MEMORY_STORE_CAP = 5_000;
const memoryStore = new Map<string, RateLimitBucket>();

let redisClient: Redis | null | undefined;

function getRedisClient() {
  if (redisClient !== undefined) return redisClient;

  const url = process.env.UPSTASH_REDIS_REST_URL;
  const token = process.env.UPSTASH_REDIS_REST_TOKEN;

  if (!url || !token) {
    redisClient = null;
    return redisClient;
  }

  redisClient = new Redis({
    url,
    token,
  });

  return redisClient;
}

function pruneMemoryStore(now: number) {
  if (memoryStore.size <= MEMORY_STORE_CAP) return;

  for (const [key, bucket] of memoryStore.entries()) {
    if (bucket.resetAt <= now) memoryStore.delete(key);
  }

  while (memoryStore.size > MEMORY_STORE_CAP) {
    const oldestKey = memoryStore.keys().next().value;
    if (!oldestKey) break;
    memoryStore.delete(oldestKey);
  }
}

function memoryRateLimit(key: string, options: RateLimitOptions, now = Date.now()): RateLimitResult {
  pruneMemoryStore(now);

  const scopedKey = `${options.prefix ?? "proposalcraft"}:${key}`;
  const existing = memoryStore.get(scopedKey);

  if (!existing || existing.resetAt <= now) {
    memoryStore.set(scopedKey, {
      count: 1,
      resetAt: now + options.windowMs,
    });

    return {
      allowed: true,
      retryAfterSeconds: 0,
      remaining: options.limit - 1,
      limit: options.limit,
    };
  }

  if (existing.count >= options.limit) {
    return {
      allowed: false,
      retryAfterSeconds: Math.max(1, Math.ceil((existing.resetAt - now) / 1000)),
      remaining: 0,
      limit: options.limit,
    };
  }

  existing.count += 1;

  return {
    allowed: true,
    retryAfterSeconds: 0,
    remaining: Math.max(0, options.limit - existing.count),
    limit: options.limit,
  };
}

async function redisRateLimit(key: string, options: RateLimitOptions, now = Date.now()) {
  const redis = getRedisClient();
  if (!redis) return null;

  const windowSlot = Math.floor(now / options.windowMs);
  const redisKey = `${options.prefix ?? "proposalcraft"}:${key}:${windowSlot}`;
  const expiresInSeconds = Math.ceil(options.windowMs / 1000) + 5;

  try {
    const count = await redis.incr(redisKey);

    if (count === 1) {
      await redis.expire(redisKey, expiresInSeconds);
    }

    const remaining = Math.max(0, options.limit - count);
    const retryAfterSeconds = Math.max(1, Math.ceil((options.windowMs - (now % options.windowMs)) / 1000));

    return {
      allowed: count <= options.limit,
      retryAfterSeconds: count <= options.limit ? 0 : retryAfterSeconds,
      remaining,
      limit: options.limit,
    } satisfies RateLimitResult;
  } catch {
    return null;
  }
}

export async function checkRateLimit(key: string, options: RateLimitOptions): Promise<RateLimitResult> {
  const fromRedis = await redisRateLimit(key, options);
  if (fromRedis) return fromRedis;
  return memoryRateLimit(key, options);
}

export function getClientIp(request: Request) {
  const forwarded = request.headers.get("x-forwarded-for");
  if (forwarded) {
    const firstIp = forwarded.split(",")[0]?.trim();
    if (firstIp) return firstIp;
  }

  const realIp = request.headers.get("x-real-ip")?.trim();
  if (realIp) return realIp;

  return "unknown";
}

export function resetRateLimitStateForTests() {
  memoryStore.clear();
}
