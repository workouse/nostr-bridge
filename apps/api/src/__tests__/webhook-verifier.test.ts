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

  it("verifies arr (Sonarr/Radarr) HEADER_TOKEN using X-Webhook-Secret header", async () => {
    const provider = getProviderById("arr");
    const secret = "arr_secret_key_555";

    const resultValid = await verifyWebhookSignature({
      provider,
      secret,
      rawBody: '{"eventType":"Download"}',
      headers: { "X-Webhook-Secret": secret },
      queryParams: {},
    });
    expect(resultValid.valid).toBe(true);

    const resultInvalid = await verifyWebhookSignature({
      provider,
      secret,
      rawBody: '{"eventType":"Download"}',
      headers: { "X-Webhook-Secret": "wrong" },
      queryParams: {},
    });
    expect(resultInvalid.valid).toBe(false);
  });

  it("verifies radarr HEADER_TOKEN using X-Webhook-Secret header or ?secret= param", async () => {
    const provider = getProviderById("radarr");
    const secret = "radarr_secret_key_777";

    const resultValidHeader = await verifyWebhookSignature({
      provider,
      secret,
      rawBody: '{"eventType":"MovieAdded"}',
      headers: { "X-Webhook-Secret": secret },
      queryParams: {},
    });
    expect(resultValidHeader.valid).toBe(true);

    const resultValidQuery = await verifyWebhookSignature({
      provider,
      secret,
      rawBody: '{"eventType":"MovieAdded"}',
      headers: {},
      queryParams: { secret },
    });
    expect(resultValidQuery.valid).toBe(true);
  });

  it("verifies sonarr HEADER_TOKEN using X-Webhook-Secret header or ?secret= param", async () => {
    const provider = getProviderById("sonarr");
    const secret = "sonarr_secret_key_888";

    const resultValid = await verifyWebhookSignature({
      provider,
      secret,
      rawBody: '{"eventType":"Download"}',
      headers: { "X-Webhook-Secret": secret },
      queryParams: {},
    });
    expect(resultValid.valid).toBe(true);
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

  it("verifies secret token containing '+' when query parameter decoded '+' into space ' '", async () => {
    const provider = getProviderById("custom");
    const secret = "whsec_GDQz8cyCuT+4j3JI6J7SzUiunZFiuJq9";

    // URL parser decodes '+' into space ' ' in query parameter object
    const decodedSecretInQuery = "whsec_GDQz8cyCuT 4j3JI6J7SzUiunZFiuJq9";

    const resultValid = await verifyWebhookSignature({
      provider,
      secret,
      rawBody: '{"type":"email.delivered"}',
      headers: {},
      queryParams: { secret: decodedSecretInQuery },
    });
    expect(resultValid.valid).toBe(true);
  });

  it("verifies resend provider using query parameter token containing '+'", async () => {
    const provider = getProviderById("resend");
    const secret = "whsec_GDQz8cyCuT+4j3JI6J7SzUiunZFiuJq9";

    const resultValid = await verifyWebhookSignature({
      provider,
      secret,
      rawBody: '{"type":"email.delivered"}',
      headers: {},
      queryParams: { secret: "whsec_GDQz8cyCuT 4j3JI6J7SzUiunZFiuJq9" },
    });
    expect(resultValid.valid).toBe(true);
  });
});
