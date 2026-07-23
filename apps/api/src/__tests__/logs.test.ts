import { describe, it, expect } from "vitest";
import app from "../index";
import { generateEphemeralKeypair, buildNip98Header } from "@nostrbridge/nostr";

describe("Execution Logs API Endpoints", () => {
  const mockEnv = {
    JWT_SECRET: "super-secret-jwt-key-for-testing-only-32bytes",
    DB: {
      prepare: (
        query: string,
      ): {
        bind: (...args: unknown[]) => {
          first: <T>() => Promise<T>;
          all: () => Promise<{ results: unknown[] }>;
          run: () => Promise<{ success: boolean }>;
        };
      } => {
        return {
          bind: (
            ...args: unknown[]
          ): {
            first: <T>() => Promise<T>;
            all: () => Promise<{ results: unknown[] }>;
            run: () => Promise<{ success: boolean }>;
          } => {
            return {
              first: async <T>(): Promise<T> => {
                if (query.includes("COUNT(*)")) {
                  return { count: 1 } as unknown as T;
                }
                if (query.includes("WHERE l.id = ? AND r.user_pubkey = ?")) {
                  if (args[0] === "not-found-log") {
                    return null as unknown as T;
                  }
                  if (args[0] === "no-event-log") {
                    return {
                      id: "no-event-log",
                      rule_id: "rule-1",
                      status: "FAILED",
                      generated_event: null,
                      delivery_details: JSON.stringify([]),
                      target_relays: JSON.stringify(["wss://relay.damus.io"]),
                    } as unknown as T;
                  }
                  return {
                    id: "valid-log-1",
                    rule_id: "rule-1",
                    status: "FAILED",
                    generated_event: JSON.stringify({
                      id: "event-123",
                      pubkey: "pubkey-123",
                      created_at: 1700000000,
                      kind: 1,
                      tags: [],
                      content: "Test reshare event",
                      sig: "sig-123",
                    }),
                    delivery_details: JSON.stringify([
                      {
                        relay: "wss://relay.damus.io",
                        success: false,
                        message: "Connection failed",
                        roundtripMs: 100,
                      },
                    ]),
                    target_relays: JSON.stringify(["wss://relay.damus.io"]),
                  } as unknown as T;
                }
                return null as unknown as T;
              },
              all: async (): Promise<{ results: unknown[] }> => {
                return {
                  results: [
                    {
                      id: "log-1",
                      rule_id: "rule-1",
                      status: "SUCCESS",
                      incoming_payload: JSON.stringify({ hello: "world" }),
                      generated_event: JSON.stringify({ id: "ev-1" }),
                      delivery_details: JSON.stringify([]),
                      credits_deducted: 10,
                      created_at: new Date().toISOString(),
                      rule_name: "Test Rule",
                    },
                  ],
                };
              },
              run: async (): Promise<{ success: boolean }> => {
                return { success: true };
              },
            };
          },
        };
      },
    },
  };

  it("GET /api/v1/logs requires authentication", async () => {
    const res = await app.request("http://localhost/api/v1/logs");
    expect(res.status).toBe(401);
  });

  it("GET /api/v1/logs succeeds with NIP-98 auth header", async () => {
    const { privkey } = generateEphemeralKeypair();
    const url = "http://localhost/api/v1/logs";
    const authHeader = await buildNip98Header(url, "GET", privkey);

    const res = await app.request(
      url,
      {
        method: "GET",
        headers: { Authorization: authHeader },
      },
      mockEnv,
    );

    expect(res.status).toBe(200);
    const data = await res.json<{ success: boolean; logs: unknown[] }>();
    expect(data.success).toBe(true);
    expect(Array.isArray(data.logs)).toBe(true);
  });

  it("POST /api/v1/logs/:id/retry returns 404 if log not found", async () => {
    const { privkey } = generateEphemeralKeypair();
    const url = "http://localhost/api/v1/logs/not-found-log/retry";
    const authHeader = await buildNip98Header(url, "POST", privkey);

    const res = await app.request(
      url,
      {
        method: "POST",
        headers: {
          Authorization: authHeader,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({ scope: "failed" }),
      },
      mockEnv,
    );

    expect(res.status).toBe(404);
    const data = await res.json<{ success: boolean; error: string }>();
    expect(data.success).toBe(false);
    expect(data.error).toContain("Execution log not found");
  });

  it("POST /api/v1/logs/:id/retry returns 400 if no generated_event", async () => {
    const { privkey } = generateEphemeralKeypair();
    const url = "http://localhost/api/v1/logs/no-event-log/retry";
    const authHeader = await buildNip98Header(url, "POST", privkey);

    const res = await app.request(
      url,
      {
        method: "POST",
        headers: {
          Authorization: authHeader,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({ scope: "failed" }),
      },
      mockEnv,
    );

    expect(res.status).toBe(400);
    const data = await res.json<{ success: boolean; error: string }>();
    expect(data.success).toBe(false);
    expect(data.error).toContain("No signed Nostr event exists");
  });

  it("POST /api/v1/logs/:id/retry succeeds and attempts reshare", async () => {
    const { privkey } = generateEphemeralKeypair();
    const url = "http://localhost/api/v1/logs/valid-log-1/retry";
    const authHeader = await buildNip98Header(url, "POST", privkey);

    const res = await app.request(
      url,
      {
        method: "POST",
        headers: {
          Authorization: authHeader,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({ scope: "failed" }),
      },
      mockEnv,
    );

    expect(res.status).toBe(200);
    const data = await res.json<{
      success: boolean;
      message: string;
      delivery_details: unknown[];
    }>();
    expect(data.success).toBe(true);
    expect(data.message).toContain("Reshared event");
    expect(Array.isArray(data.delivery_details)).toBe(true);
  });
});
