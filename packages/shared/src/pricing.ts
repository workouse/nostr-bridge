import { z } from "zod";
import { UserSchema } from "./schemas/user";

export type User = z.infer<typeof UserSchema>;

export const DEFAULT_LIGHTNING_ADDRESS = "delirehberi@emre.xyz";

export const TIER_PRICING = {
  FREE: {
    maxShares: 100,
    maxEndpoints: 2,
  },
  PREMIUM: {
    usdPrice: 10,
    maxShares: 5000,
    maxEndpoints: 10,
    durationDays: 30,
  },
  PAY_GO: {
    shareCostSats: 10,
    endpointCostSats: 100,
  },
} as const;

/**
 * Converts a USD amount to Satoshis based on the current BTC/USD exchange rate.
 */
export function usdToSats(usdAmount: number, btcUsdRate: number): number {
  if (btcUsdRate <= 0 || usdAmount <= 0) {
    return 0;
  }
  const btcAmount = usdAmount / btcUsdRate;
  return Math.round(btcAmount * 100_000_000);
}

/**
 * Checks if a user's PREMIUM subscription is currently active and unexpired.
 */
export function isSubscriptionActive(
  user: Pick<User, "subscription_tier" | "subscription_expires_at">,
  now: Date = new Date(),
): boolean {
  if (user.subscription_tier !== "PREMIUM") {
    return false;
  }

  if (!user.subscription_expires_at) {
    return false;
  }

  const expirationDate = new Date(user.subscription_expires_at);
  return expirationDate.getTime() > now.getTime();
}

/**
 * Calculates the new expiration date string (+30 days).
 * If the subscription is already active, extends the current expiration by 30 days.
 */
export function calculateSubscriptionExpiration(
  currentExpiresAt?: string | Date | null,
  paidAt: Date = new Date(),
): string {
  let baseTime = paidAt.getTime();

  if (currentExpiresAt) {
    const parsedCurrent = new Date(currentExpiresAt).getTime();
    if (!isNaN(parsedCurrent) && parsedCurrent > baseTime) {
      baseTime = parsedCurrent;
    }
  }

  const durationMs = TIER_PRICING.PREMIUM.durationDays * 24 * 60 * 60 * 1000;
  return new Date(baseTime + durationMs).toISOString();
}
