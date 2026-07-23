import type { Env } from "../types";

const FALLBACK_BTC_USD_PRICE = 65000;

export async function getBtcUsdPrice(env: Env): Promise<number> {
  const cacheKey = "btc_usd_price";

  if (env?.CACHE_KV) {
    try {
      const cachedPrice = await env.CACHE_KV.get(cacheKey);
      if (cachedPrice) {
        const parsed = parseFloat(cachedPrice);
        if (!isNaN(parsed) && parsed > 0) {
          return parsed;
        }
      }
    } catch (_err) {
      // KV cache read fallback
    }
  }

  let fetchedPrice: number | null = null;

  try {
    const res = await fetch(
      "https://api.binance.com/api/v3/ticker/price?symbol=BTCUSDT",
      { headers: { Accept: "application/json" } },
    );
    if (res.ok) {
      const data = (await res.json()) as { price?: string };
      if (data && data.price) {
        const p = parseFloat(data.price);
        if (!isNaN(p) && p > 0) {
          fetchedPrice = p;
        }
      }
    }
  } catch (_err) {
    // API fetch error fallback
  }

  const finalPrice = fetchedPrice ?? FALLBACK_BTC_USD_PRICE;

  if (env?.CACHE_KV && fetchedPrice) {
    try {
      await env.CACHE_KV.put(cacheKey, finalPrice.toString(), {
        expirationTtl: 600, // Cache for 10 minutes
      });
    } catch (_err) {
      // KV cache write fallback
    }
  }

  return finalPrice;
}
