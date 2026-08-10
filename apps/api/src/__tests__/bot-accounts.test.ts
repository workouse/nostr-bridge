import { describe, it, expect } from "vitest";
import app from "../index";

describe("Bot Accounts API", () => {
  it("requires authentication for listing bot accounts", async () => {
    const res = await app.request("http://localhost/api/v1/bot-accounts", {
      method: "GET",
    });

    expect(res.status).toBe(401);
  });
});
