import { describe, it, expect } from "vitest";
import {
  parseBunkerUri,
  signRuleEvent,
  generateEphemeralKeypair,
  type UnsignedNostrEvent,
} from "../index";

describe("NIP-46 Bunker Parser & Signing Integration", () => {
  const sampleKp = generateEphemeralKeypair();
  const validPubkey = sampleKp.pubkey;

  const sampleBunkerUri = `bunker://${validPubkey}?relay=wss://relay.nsecbunker.com&secret=testsecret123`;

  it("parses valid bunker URI string correctly", () => {
    const parsed = parseBunkerUri(sampleBunkerUri);
    expect(parsed.remotePubkey).toBe(validPubkey);
    expect(parsed.relayUrl).toBe("wss://relay.nsecbunker.com");
    expect(parsed.relayUrls).toEqual(["wss://relay.nsecbunker.com"]);
    expect(parsed.secret).toBe("testsecret123");
  });

  it("parses multiple relay URLs in bunker URI correctly", () => {
    const multiRelayUri = `bunker://${validPubkey}?relay=wss://relay.emre.xyz&relay=wss://nos.lol&relay=wss://relay.primal.net&secret=testsecret123`;
    const parsed = parseBunkerUri(multiRelayUri);
    expect(parsed.remotePubkey).toBe(validPubkey);
    expect(parsed.relayUrl).toBe("wss://relay.emre.xyz");
    expect(parsed.relayUrls).toEqual([
      "wss://relay.emre.xyz",
      "wss://nos.lol",
      "wss://relay.primal.net",
    ]);
    expect(parsed.secret).toBe("testsecret123");
  });

  it("parses nostrconnect:// scheme as bunker://", () => {
    const nostrConnectUri = `nostrconnect://${validPubkey}?relay=wss://nos.lol`;
    const parsed = parseBunkerUri(nostrConnectUri);
    expect(parsed.remotePubkey).toBe(validPubkey);
    expect(parsed.relayUrl).toBe("wss://nos.lol");
    expect(parsed.secret).toBeUndefined();
  });

  it("throws error for invalid bunker URI schemes", () => {
    expect(() => parseBunkerUri("https://invalid.url")).toThrow(
      "Invalid bunker URI format",
    );
  });

  it("throws explanatory error when NIP-47 NWC URL is passed", () => {
    const nwcUrl =
      "nostr+walletconnect://96d15fa066531c2ffdf84d16087c07a30900dda186c23bbd49ac384b3dfaee2a?relay=wss://relay.getalby.com&secret=f570a614daf67deeea4205a95589faa3a927e195eb9bc3a2b80f79cdd22d059e";
    expect(() => parseBunkerUri(nwcUrl)).toThrow(
      "NIP-47 Nostr Wallet Connect (NWC) URI for Lightning payments",
    );
  });

  it("throws error when signing_type is NIP_46 but nip46_bunker_uri is missing", async () => {
    const sampleUnsigned: UnsignedNostrEvent = {
      kind: 1,
      created_at: 1700000000,
      tags: [],
      content: "Hello Nostr",
    };

    await expect(
      signRuleEvent(sampleUnsigned, { signing_type: "NIP_46" }),
    ).rejects.toThrow("Rule relies on NIP_46 but nip46_bunker_uri is missing");
  });
});
