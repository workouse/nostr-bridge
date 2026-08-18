import { describe, it, expect, vi, afterEach } from "vitest";
import {
  normalizeRelayUrl,
  fetchNip05Relays,
  resolveUserDefaultRelays,
} from "../profileFetcher";

describe("profileFetcher - Relay Resolution & NIP-05", () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  describe("normalizeRelayUrl", () => {
    it("should format raw relay URLs properly", () => {
      expect(normalizeRelayUrl("relay.damus.io")).toBe("wss://relay.damus.io");
      expect(normalizeRelayUrl("wss://nos.lol/")).toBe("wss://nos.lol");
      expect(normalizeRelayUrl("  ws://localhost:8080/path/  ")).toBe(
        "ws://localhost:8080/path",
      );
    });

    it("should return null for invalid URLs", () => {
      expect(normalizeRelayUrl("")).toBeNull();
      expect(normalizeRelayUrl("http://not-websocket.com")).toBeNull();
      expect(normalizeRelayUrl("invalid-url-:::format")).toBeNull();
    });
  });

  describe("fetchNip05Relays", () => {
    it("should fetch and parse relays from .well-known/nostr.json", async () => {
      const mockPubkey =
        "b0635d0ba78f205654a650831bd63b272915042016263b3e0cd9c6b5e2179805";
      const mockJsonResponse = {
        names: {
          delirehber: mockPubkey,
        },
        relays: {
          [mockPubkey]: [
            "wss://relay.emre.xyz",
            "wss://relay.damus.io/",
            "invalid-url-:::format",
          ],
        },
      };

      const fetchSpy = vi.spyOn(globalThis, "fetch").mockResolvedValueOnce({
        ok: true,
        json: async () => mockJsonResponse,
      } as Response);

      const relays = await fetchNip05Relays("delirehber@emre.xyz", mockPubkey);

      expect(fetchSpy).toHaveBeenCalledWith(
        "https://emre.xyz/.well-known/nostr.json?name=delirehber",
        expect.objectContaining({ headers: { Accept: "application/json" } }),
      );
      expect(relays).toEqual(["wss://relay.emre.xyz", "wss://relay.damus.io"]);
    });

    it("should handle domain-only NIP-05 identifiers (e.g. emre.xyz)", async () => {
      const mockPubkey =
        "b0635d0ba78f205654a650831bd63b272915042016263b3e0cd9c6b5e2179805";
      const mockJsonResponse = {
        names: {
          _: mockPubkey,
        },
        relays: {
          [mockPubkey]: ["wss://relay.emre.xyz"],
        },
      };

      const fetchSpy = vi.spyOn(globalThis, "fetch").mockResolvedValueOnce({
        ok: true,
        json: async () => mockJsonResponse,
      } as Response);

      const relays = await fetchNip05Relays("emre.xyz", mockPubkey);

      expect(fetchSpy).toHaveBeenCalledWith(
        "https://emre.xyz/.well-known/nostr.json?name=_",
        expect.anything(),
      );
      expect(relays).toEqual(["wss://relay.emre.xyz"]);
    });

    it("should return empty array gracefully on network errors", async () => {
      vi.spyOn(globalThis, "fetch").mockRejectedValueOnce(
        new Error("Network Error"),
      );

      const relays = await fetchNip05Relays("delirehber@emre.xyz");
      expect(relays).toEqual([]);
    });
  });

  describe("resolveUserDefaultRelays", () => {
    it("should return default fallback relays when profile/NIP-05/NIP-65 lists are empty", async () => {
      const result = await resolveUserDefaultRelays("dummy-pubkey");
      expect(result.relays.length).toBeGreaterThan(0);
      expect(result.relays[0]).toMatch(/^wss:\/\//);
      expect(["fallback", "nip65", "nip05", "nip05_and_nip65"]).toContain(
        result.source,
      );
    });
  });
});
