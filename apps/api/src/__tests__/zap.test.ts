import { describe, it, expect } from "vitest";
import app from "../index";
import {
  generateEphemeralKeypair,
  signEventWithPrivateKey,
  type UnsignedNostrEvent,
} from "@nostrbridge/nostr";

describe("Zap & LNURL-pay Billing Integration Tests", () => {
  it("GET /.well-known/lnurlp/:pubkey returns LNURL-pay metadata", async () => {
    const res = await app.request(
      "http://localhost/.well-known/lnurlp/testpubkey123",
    );
    expect(res.status).toBe(200);

    const data = await res.json<{
      callback: string;
      maxSendable: number;
      minSendable: number;
      tag: string;
      allowsNostr: boolean;
    }>();

    expect(data.tag).toBe("payRequest");
    expect(data.allowsNostr).toBe(true);
    expect(data.callback).toContain("/api/v1/zap/callback");
  });

  it("GET /api/v1/zap/callback generates Bolt11 invoice", async () => {
    const res = await app.request(
      "http://localhost/api/v1/zap/callback?pubkey=testpubkey123&amount=50000",
    );
    expect(res.status).toBe(200);

    const data = await res.json<{ pr: string; payment_hash: string }>();
    expect(data.pr).toBeDefined();
    expect(data.payment_hash).toBeDefined();
  });

  it("GET /api/v1/zap/callback for PREMIUM tier calculates sats based on $10 USD", async () => {
    const res = await app.request(
      "http://localhost/api/v1/zap/callback?pubkey=testpubkey123&tier=PREMIUM",
    );
    expect(res.status).toBe(200);

    const data = await res.json<{ pr: string; payment_hash: string }>();
    expect(data.pr).toBeDefined();
    expect(data.payment_hash).toBeDefined();
  });

  it("GET /api/v1/zap/callback succeeds using Authorization Bearer token without pubkey query param", async () => {
    const { SignJWT } = await import("jose");
    const secretKey = new TextEncoder().encode(
      "dev_jwt_secret_key_change_in_production_32bytes_minimum",
    );
    const testPubkey =
      "1234567890abcdef1234567890abcdef1234567890abcdef1234567890abcdef";
    const token = await new SignJWT({ sub: testPubkey })
      .setProtectedHeader({ alg: "HS256" })
      .setExpirationTime("1h")
      .sign(secretKey);

    const res = await app.request(
      "http://localhost/api/v1/zap/callback?amount=20000",
      {
        headers: {
          Authorization: `Bearer ${token}`,
        },
      },
      { JWT_SECRET: "dev_jwt_secret_key_change_in_production_32bytes_minimum" },
    );
    expect(res.status).toBe(200);

    const data = await res.json<{ pr: string; payment_hash: string }>();
    expect(data.pr).toBeDefined();
    expect(data.payment_hash).toBeDefined();
  });

  it("GET /api/v1/zap/callback returns 400 when missing pubkey and no Authorization header", async () => {
    const res = await app.request(
      "http://localhost/api/v1/zap/callback?amount=20000",
    );
    expect(res.status).toBe(400);

    const data = await res.json<{ status: string; reason: string }>();
    expect(data.status).toBe("ERROR");
    expect(data.reason).toContain("Missing pubkey query parameter");
  });

  it("POST /api/v1/zap/verify validates Kind 9735 Zap Receipt", async () => {
    const userKp = generateEphemeralKeypair();
    const serviceKp = generateEphemeralKeypair();

    const zapReq: UnsignedNostrEvent = {
      kind: 9734,
      created_at: Math.floor(Date.now() / 1000),
      tags: [["p", userKp.pubkey]],
      content: "Zap test",
    };
    const signedReq = await signEventWithPrivateKey(zapReq, userKp.privkey);

    const zapReceipt: UnsignedNostrEvent = {
      kind: 9735,
      created_at: Math.floor(Date.now() / 1000),
      tags: [
        ["p", userKp.pubkey],
        ["bolt11", "lnbc1000u1p..."],
        ["description", JSON.stringify(signedReq)],
      ],
      content: "",
    };
    const signedReceipt = await signEventWithPrivateKey(
      zapReceipt,
      serviceKp.privkey,
    );

    const { SignJWT } = await import("jose");
    const secretKey = new TextEncoder().encode(
      "dev_jwt_secret_key_change_in_production_32bytes_minimum",
    );
    const token = await new SignJWT({ sub: userKp.pubkey })
      .setProtectedHeader({ alg: "HS256" })
      .setExpirationTime("1h")
      .sign(secretKey);

    const res = await app.request(
      "http://localhost/api/v1/zap/verify",
      {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          zap_receipt_event: signedReceipt,
          tier: "PREMIUM",
        }),
      },
      { JWT_SECRET: "dev_jwt_secret_key_change_in_production_32bytes_minimum" },
    );

    expect(res.status).toBe(200);
    const data = await res.json<{ success: boolean; message: string }>();
    expect(data.success).toBe(true);
    expect(data.message).toContain("Premium subscription activated/extended");
  });

  it("GET /api/v1/zap/status returns 400 when payment_hash is missing", async () => {
    const { SignJWT } = await import("jose");
    const secretKey = new TextEncoder().encode(
      "dev_jwt_secret_key_change_in_production_32bytes_minimum",
    );
    const token = await new SignJWT({
      sub: "1234567890abcdef1234567890abcdef1234567890abcdef1234567890abcdef",
    })
      .setProtectedHeader({ alg: "HS256" })
      .setExpirationTime("1h")
      .sign(secretKey);

    const res = await app.request(
      "http://localhost/api/v1/zap/status",
      {
        headers: {
          Authorization: `Bearer ${token}`,
        },
      },
      { JWT_SECRET: "dev_jwt_secret_key_change_in_production_32bytes_minimum" },
    );
    expect(res.status).toBe(400);
    const data = await res.json<{ status: string; reason: string }>();
    expect(data.status).toBe("ERROR");
  });
});
