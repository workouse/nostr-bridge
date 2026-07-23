import { describe, it, expect } from "vitest";
import app from "../index";

describe("Billing & Transaction History API", () => {
  it("GET /api/v1/billing/history requires authentication", async () => {
    const res = await app.request("http://localhost/api/v1/billing/history");
    expect(res.status).toBe(401);

    const data = await res.json<{ success: boolean; error: string }>();
    expect(data.success).toBe(false);
    expect(data.error).toContain("Unauthorized");
  });
});
