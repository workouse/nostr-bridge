import { describe, it, expect } from "vitest";
import {
  generateEphemeralKeypair,
  signEventWithPrivateKey,
  signRuleEvent,
  createNip17DirectMessageEvent,
  type UnsignedNostrEvent,
} from "../signer";
import { encryptNsec } from "../crypto";
import { broadcastToRelays } from "../broadcaster";

describe("Nostr Signer & Broadcaster", () => {
  const sampleUnsigned: UnsignedNostrEvent = {
    kind: 1,
    created_at: 1700000000,
    tags: [["t", "nostrbridge"]],
    content: "Test event from nostrbridge",
  };

  const testSecretKey =
    "0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef";

  describe("signRuleEvent with EPHEMERAL", () => {
    it("signs an event using ephemeral keypair", async () => {
      const kp = generateEphemeralKeypair();
      const signed = await signRuleEvent(sampleUnsigned, {
        signing_type: "EPHEMERAL",
        bot_privkey: kp.privkey,
        bot_pubkey: kp.pubkey,
      });

      expect(signed.id).toBeDefined();
      expect(signed.pubkey).toBe(kp.pubkey);
      expect(signed.sig).toBeDefined();
      expect(signed.content).toBe("Test event from nostrbridge");
    });
  });

  describe("signRuleEvent with USER_NSEC", () => {
    it("decrypts nsec and signs event", async () => {
      const userKp = generateEphemeralKeypair();
      const encResult = await encryptNsec(userKp.privkey, testSecretKey);
      const encJson = JSON.stringify(encResult);

      const signed = await signRuleEvent(
        sampleUnsigned,
        {
          signing_type: "USER_NSEC",
          encrypted_nsec: encJson,
        },
        testSecretKey,
      );

      expect(signed.id).toBeDefined();
      expect(signed.pubkey).toBe(userKp.pubkey);
      expect(signed.sig).toBeDefined();
    });
  });

  describe("signRuleEvent with BOT_ACCOUNT", () => {
    it("decrypts bot account private key and signs event", async () => {
      const botKp = generateEphemeralKeypair();
      const encResult = await encryptNsec(botKp.privkey, testSecretKey);
      const encJson = JSON.stringify(encResult);

      const signed = await signRuleEvent(
        sampleUnsigned,
        {
          signing_type: "BOT_ACCOUNT",
          encrypted_bot_privkey: encJson,
        },
        testSecretKey,
      );

      expect(signed.id).toBeDefined();
      expect(signed.pubkey).toBe(botKp.pubkey);
      expect(signed.sig).toBeDefined();
    });
  });

  describe("createNip17DirectMessageEvent", () => {
    it("wraps message into NIP-17 Kind 1059 Gift Wrap with recipient p tag", async () => {
      const senderKp = generateEphemeralKeypair();
      const recipientKp = generateEphemeralKeypair();

      const signed = await createNip17DirectMessageEvent(
        "Secret deployment message",
        recipientKp.pubkey,
        {
          signing_type: "EPHEMERAL",
          bot_privkey: senderKp.privkey,
          bot_pubkey: senderKp.pubkey,
        },
      );

      expect(signed.kind).toBe(1059);
      expect(signed.tags).toContainEqual(["p", recipientKp.pubkey]);
      expect(signed.content).toBeDefined();
      expect(signed.id).toBeDefined();
      expect(signed.sig).toBeDefined();
    });
  });

  describe("broadcastToRelays", () => {
    it("returns empty array for empty relay list", async () => {
      const kp = generateEphemeralKeypair();
      const signed = await signEventWithPrivateKey(sampleUnsigned, kp.privkey);
      const results = await broadcastToRelays([], signed);
      expect(results).toEqual([]);
    });

    it("handles invalid or unreachable relay connections gracefully", async () => {
      const kp = generateEphemeralKeypair();
      const signed = await signEventWithPrivateKey(sampleUnsigned, kp.privkey);
      const results = await broadcastToRelays(
        ["wss://invalid.relay.url.test:9999"],
        signed,
        500,
      );

      expect(results).toHaveLength(1);
      expect(results[0].relay).toBe("wss://invalid.relay.url.test:9999");
      expect(results[0].success).toBe(false);
    });
  });
});

