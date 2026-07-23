import { describe, it, expect } from "vitest";
import {
  verifyWebhookSignature,
  timingSafeEqual,
} from "../services/webhook-verifier";
import { getProviderById } from "@nostrbridge/shared";

describe("Webhook Verifier Service", () => {
  it("timingSafeEqual correctly matches strings", () => {
    expect(timingSafeEqual("secret123", "secret123")).toBe(true);
    expect(timingSafeEqual("secret123", "secret124")).toBe(false);
    expect(timingSafeEqual("short", "longer_secret")).toBe(false);
  });

  it("verifies HEADER_TOKEN secret matching", async () => {
    const provider = getProviderById("gitlab");
    const secret = "my_gitlab_secret_123";

    // Valid header token
    const resultValid = await verifyWebhookSignature({
      provider,
      secret,
      rawBody: '{"event":"push"}',
      headers: { "X-Gitlab-Token": secret },
      queryParams: {},
    });
    expect(resultValid.valid).toBe(true);

    // Invalid header token
    const resultInvalid = await verifyWebhookSignature({
      provider,
      secret,
      rawBody: '{"event":"push"}',
      headers: { "X-Gitlab-Token": "wrong_token" },
      queryParams: {},
    });
    expect(resultInvalid.valid).toBe(false);
  });

  it("verifies QUERY_TOKEN secret matching", async () => {
    const provider = getProviderById("plex");
    const secret = "plex_secret_99";

    const resultValid = await verifyWebhookSignature({
      provider,
      secret,
      rawBody: '{"event":"media.scrobble"}',
      headers: {},
      queryParams: { secret },
    });
    expect(resultValid.valid).toBe(true);

    const resultInvalid = await verifyWebhookSignature({
      provider,
      secret,
      rawBody: '{"event":"media.scrobble"}',
      headers: {},
      queryParams: { secret: "invalid_secret" },
    });
    expect(resultInvalid.valid).toBe(false);
  });

  it("returns true when no secret is configured for rule", async () => {
    const provider = getProviderById("github");
    const result = await verifyWebhookSignature({
      provider,
      secret: "",
      rawBody: "{}",
      headers: {},
      queryParams: {},
    });
    expect(result.valid).toBe(true);
  });
});
