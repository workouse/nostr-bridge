import { describe, it, expect } from "vitest";
import app from "../index";
import {
  generateEphemeralKeypair,
  buildNip98Header,
  signEventWithPrivateKey,
  type UnsignedNostrEvent,
} from "@nostrbridge/nostr";

describe("NIP-98 Authentication & Login Endpoint", () => {
  const mockEnv = {
    JWT_SECRET: "super-secret-jwt-key-for-testing-only-32bytes",
    DB: {
      prepare: (
        _query: string,
      ): {
        bind: (...args: unknown[]) => {
          run: () => Promise<{ success: boolean }>;
          first: <T>() => Promise<T>;
        };
      } => ({
        bind: (
          ...args: unknown[]
        ): {
          run: () => Promise<{ success: boolean }>;
          first: <T>() => Promise<T>;
        } => ({
          run: async (): Promise<{ success: boolean }> => ({ success: true }),
          first: async <T>(): Promise<T> =>
            ({
              pubkey: args[0] as string,
              credit_balance: 0,
              subscription_tier: "FREE",
              total_shares_count: 0,
              total_endpoints_count: 0,
              created_at: new Date().toISOString(),
              updated_at: new Date().toISOString(),
            }) as T,
        }),
      }),
    },
  };

  it("POST /api/v1/auth/login succeeds with valid NIP-98 Authorization header", async () => {
    const { privkey, pubkey } = generateEphemeralKeypair();
    const loginUrl = "http://localhost/api/v1/auth/login";
    const authHeader = await buildNip98Header(loginUrl, "POST", privkey);

    const res = await app.request(
      loginUrl,
      {
        method: "POST",
        headers: {
          Authorization: authHeader,
        },
      },
      mockEnv,
    );

    expect(res.status).toBe(200);
    const data = await res.json<{
      success: boolean;
      token: string;
      user: { pubkey: string };
    }>();
    expect(data.success).toBe(true);
    expect(data.token).toBeDefined();
    expect(data.user.pubkey).toBe(pubkey);
  });

  it("POST /api/v1/auth/login succeeds with NIP-98 authHeader in JSON body", async () => {
    const { privkey, pubkey } = generateEphemeralKeypair();
    const loginUrl = "http://localhost/api/v1/auth/login";
    const authHeader = await buildNip98Header(loginUrl, "POST", privkey);

    const res = await app.request(
      loginUrl,
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ authHeader }),
      },
      mockEnv,
    );

    expect(res.status).toBe(200);
    const data = await res.json<{
      success: boolean;
      token: string;
      user: { pubkey: string };
    }>();
    expect(data.success).toBe(true);
    expect(data.token).toBeDefined();
    expect(data.user.pubkey).toBe(pubkey);
  });

  it("POST /api/v1/auth/login succeeds with signed Nostr event object in JSON body", async () => {
    const { privkey, pubkey } = generateEphemeralKeypair();
    const loginUrl = "http://localhost/api/v1/auth/login";
    const unsignedEvent: UnsignedNostrEvent = {
      kind: 27235,
      created_at: Math.floor(Date.now() / 1000),
      tags: [
        ["u", loginUrl],
        ["method", "POST"],
      ],
      content: "",
    };
    const signedEvent = await signEventWithPrivateKey(unsignedEvent, privkey);

    const res = await app.request(
      loginUrl,
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ event: signedEvent }),
      },
      mockEnv,
    );

    expect(res.status).toBe(200);
    const data = await res.json<{
      success: boolean;
      token: string;
      user: { pubkey: string };
    }>();
    expect(data.success).toBe(true);
    expect(data.token).toBeDefined();
    expect(data.user.pubkey).toBe(pubkey);
  });

  it("POST /api/v1/auth/login returns 400 when NIP-98 header and body are missing", async () => {
    const res = await app.request(
      "http://localhost/api/v1/auth/login",
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({}),
      },
      mockEnv,
    );

    expect(res.status).toBe(400);
    const data = await res.json<{ success: boolean; error: string }>();
    expect(data.success).toBe(false);
    expect(data.error).toContain(
      "Missing or invalid NIP-98 authorization header or event payload",
    );
  });

  it("POST /api/v1/auth/login returns 401 with explicit error message on invalid NIP-98 signature", async () => {
    const { privkey } = generateEphemeralKeypair();
    // Build NIP-98 header for a different URL to trigger verification error
    const authHeader = await buildNip98Header(
      "http://localhost/other/path",
      "POST",
      privkey,
    );

    const res = await app.request(
      "http://localhost/api/v1/auth/login",
      {
        method: "POST",
        headers: {
          Authorization: authHeader,
        },
      },
      mockEnv,
    );

    expect(res.status).toBe(401);
    const data = await res.json<{ success: boolean; error: string }>();
    expect(data.success).toBe(false);
    expect(data.error).toContain("Authentication failed: URL mismatch");
  });
});
