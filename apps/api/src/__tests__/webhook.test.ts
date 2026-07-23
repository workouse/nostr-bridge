import { describe, it, expect } from "vitest";
import app from "../index";

describe("Webhook Intake Endpoint", () => {
  it("returns 404 if rule does not exist", async () => {
    const res = await app.request(
      "http://localhost/v1/wh/non-existent-rule-id",
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "test" }),
      },
    );

    expect(res.status).toBe(404);
    const data = await res.json<{ success: boolean; error: string }>();
    expect(data.success).toBe(false);
    expect(data.error).toContain("rule not found");
  });
});
