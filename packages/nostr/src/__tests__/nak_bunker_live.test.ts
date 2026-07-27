import { describe, it, expect } from "vitest";
import { parseBunkerUri } from "../nip46Client";

describe("NIP-46 Live Bunker Integration Test", () => {
  const bunkerUri =
    "bunker://46f3c7bb33cc3019049b76dc89dbb96e34c247bdda68b6ad8632682793ff8a1a?relay=wss%3A%2F%2Frelay.emre.xyz&relay=wss%3A%2F%2Fnos.lol&relay=wss%3A%2F%2Frelay.primal.net&relay=wss%3A%2F%2Frelay.nos.social&secret=uixkRWxVSfrd";

  it("parses multiple relay URLs correctly", () => {
    const options = parseBunkerUri(bunkerUri);
    expect(options.remotePubkey).toBe(
      "46f3c7bb33cc3019049b76dc89dbb96e34c247bdda68b6ad8632682793ff8a1a",
    );
    expect(options.relayUrls).toContain("wss://relay.emre.xyz");
    expect(options.relayUrls).toContain("wss://nos.lol");
    expect(options.relayUrls).toContain("wss://relay.primal.net");
    expect(options.relayUrls).toContain("wss://relay.nos.social");
    expect(options.secret).toBe("uixkRWxVSfrd");
  });
});
