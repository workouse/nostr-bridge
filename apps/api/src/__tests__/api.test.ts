import { describe, it, expect } from "vitest";
import app from "../index";

describe("NostrBridge API Core Endpoints", () => {
  it("GET /health returns status ok", async () => {
    const res = await app.request("http://localhost/health");
    expect(res.status).toBe(200);

    const data = await res.json<{ status: string; service: string }>();
    expect(data.status).toBe("ok");
    expect(data.service).toBe("nostrbridge-api");
  });

  it("GET /404 returns not found error", async () => {
    const res = await app.request("http://localhost/invalid-route");
    expect(res.status).toBe(404);

    const data = await res.json<{ success: boolean; error: string }>();
    expect(data.success).toBe(false);
    expect(data.error).toBe("Endpoint not found");
  });

  it("GET /api/v1/rules without auth header returns 401", async () => {
    const res = await app.request("http://localhost/api/v1/rules");
    expect(res.status).toBe(401);

    const data = await res.json<{ success: boolean; error: string }>();
    expect(data.success).toBe(false);
    expect(data.error).toContain("Unauthorized");
  });
});
