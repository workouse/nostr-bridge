import { describe, it, expect } from "vitest";
import {
  usdToSats,
  isSubscriptionActive,
  calculateSubscriptionExpiration,
  DEFAULT_LIGHTNING_ADDRESS,
  TIER_PRICING,
} from "../pricing";

describe("Pricing and Subscription Unit Tests", () => {
  it("should define default lightning address and tier pricing", () => {
    expect(DEFAULT_LIGHTNING_ADDRESS).toBe("delirehberi@emre.xyz");
    expect(TIER_PRICING.FREE.maxShares).toBe(100);
    expect(TIER_PRICING.PREMIUM.usdPrice).toBe(10);
  });

  it("should accurately convert USD to Sats", () => {
    const rate = 65000; // 1 BTC = $65,000
    // $10 USD at $65,000/BTC = 10 / 65000 = 0.00015384615 BTC = 15385 Sats
    const sats = usdToSats(10, rate);
    expect(sats).toBe(15385);
    expect(usdToSats(0, rate)).toBe(0);
    expect(usdToSats(10, 0)).toBe(0);
  });

  it("should evaluate isSubscriptionActive correctly", () => {
    const now = new Date("2026-07-22T12:00:00Z");
    const futureDate = "2026-08-22T12:00:00Z";
    const pastDate = "2026-07-01T12:00:00Z";

    expect(
      isSubscriptionActive(
        { subscription_tier: "PREMIUM", subscription_expires_at: futureDate },
        now,
      ),
    ).toBe(true);

    expect(
      isSubscriptionActive(
        { subscription_tier: "PREMIUM", subscription_expires_at: pastDate },
        now,
      ),
    ).toBe(false);

    expect(
      isSubscriptionActive(
        { subscription_tier: "FREE", subscription_expires_at: futureDate },
        now,
      ),
    ).toBe(false);

    expect(
      isSubscriptionActive(
        { subscription_tier: "PAY_GO", subscription_expires_at: futureDate },
        now,
      ),
    ).toBe(false);
  });

  it("should calculate 30-day subscription expiration date", () => {
    const paidAt = new Date("2026-07-22T12:00:00Z");
    const newExpiresAt = calculateSubscriptionExpiration(null, paidAt);
    expect(newExpiresAt).toBe("2026-08-21T12:00:00.000Z");

    // Extension when current subscription is active until 2026-08-01
    const currentExpiry = "2026-08-01T12:00:00.000Z";
    const extended = calculateSubscriptionExpiration(currentExpiry, paidAt);
    expect(extended).toBe("2026-08-31T12:00:00.000Z");
  });
});
