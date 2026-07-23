import type { MiddlewareHandler } from "hono";
import type { AppEnv } from "../types";

const inMemoryStore = new Map<string, { count: number; expiresAt: number }>();

export function createRateLimiter(options: {
  maxRequests: number;
  windowSeconds: number;
}): MiddlewareHandler<AppEnv> {
  const { maxRequests, windowSeconds } = options;

  return async (c, next) => {
    const ip =
      c.req.header("cf-connecting-ip") ||
      c.req.header("x-forwarded-for")?.split(",")[0]?.trim() ||
      "127.0.0.1";

    const currentMinute = Math.floor(Date.now() / (windowSeconds * 1000));
    const kvKey = `ratelimit:${ip}:${currentMinute}`;
    let currentCount = 0;

    if (c.env?.CACHE_KV) {
      try {
        const val = await c.env.CACHE_KV.get(kvKey);
        currentCount = val ? parseInt(val, 10) : 0;

        if (currentCount >= maxRequests) {
          return c.json(
            {
              success: false,
              error: `Rate limit exceeded. Maximum ${maxRequests} requests per ${windowSeconds} seconds.`,
            },
            429,
          );
        }

        await c.env.CACHE_KV.put(kvKey, String(currentCount + 1), {
          expirationTtl: windowSeconds * 2,
        });
      } catch (_err) {
        // KV fallback to in-memory
      }
    } else {
      // In-memory fallback
      const now = Date.now();
      const record = inMemoryStore.get(ip);

      if (record && record.expiresAt > now) {
        if (record.count >= maxRequests) {
          return c.json(
            {
              success: false,
              error: `Rate limit exceeded. Maximum ${maxRequests} requests per ${windowSeconds} seconds.`,
            },
            429,
          );
        }
        record.count += 1;
      } else {
        inMemoryStore.set(ip, {
          count: 1,
          expiresAt: now + windowSeconds * 1000,
        });
      }
    }

    return await next();
  };
}
