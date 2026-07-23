import { describe, it, expect } from "vitest";
import { verifyZapReceipt, computeSha256Hex } from "../zap";
import {
  generateEphemeralKeypair,
  signEventWithPrivateKey,
  type UnsignedNostrEvent,
} from "../signer";

describe("Nostr Zap Verification Unit Tests", () => {
  it("should compute SHA-256 hex string", () => {
    const text = '{"kind":9734,"content":""}';
    const hash = computeSha256Hex(text);
    expect(hash).toHaveLength(64);
  });

  it("should successfully verify a valid Kind 9735 Zap Receipt event", async () => {
    const recipientKeypair = generateEphemeralKeypair();
    const zapServiceKeypair = generateEphemeralKeypair();

    const zapRequestEvent: UnsignedNostrEvent = {
      kind: 9734,
      created_at: Math.floor(Date.now() / 1000),
      tags: [
        ["p", recipientKeypair.pubkey],
        ["relays", "wss://relay.damus.io"],
        ["amount", "10000"],
      ],
      content: "Zap for NostrBridge Premium",
    };
    const signedZapRequest = await signEventWithPrivateKey(
      zapRequestEvent,
      recipientKeypair.privkey,
    );
    const zapRequestJson = JSON.stringify(signedZapRequest);

    const zapReceiptEvent: UnsignedNostrEvent = {
      kind: 9735,
      created_at: Math.floor(Date.now() / 1000),
      tags: [
        ["p", recipientKeypair.pubkey],
        ["bolt11", "lnbc100n1p..."],
        ["description", zapRequestJson],
      ],
      content: "",
    };

    const signedZapReceipt = await signEventWithPrivateKey(
      zapReceiptEvent,
      zapServiceKeypair.privkey,
    );

    const result = verifyZapReceipt(signedZapReceipt, recipientKeypair.pubkey);
    expect(result.valid).toBe(true);
    expect(result.recipientPubkey).toBe(recipientKeypair.pubkey);
    expect(result.bolt11).toBe("lnbc100n1p...");
    expect(result.descriptionHash).toBe(computeSha256Hex(zapRequestJson));
  });

  it("should reject Kind 9735 with mismatched recipient pubkey", async () => {
    const recipientKeypair = generateEphemeralKeypair();
    const otherKeypair = generateEphemeralKeypair();
    const zapServiceKeypair = generateEphemeralKeypair();

    const zapRequestJson = JSON.stringify({
      kind: 9734,
      pubkey: recipientKeypair.pubkey,
      tags: [],
    });

    const zapReceiptEvent: UnsignedNostrEvent = {
      kind: 9735,
      created_at: Math.floor(Date.now() / 1000),
      tags: [
        ["p", recipientKeypair.pubkey],
        ["bolt11", "lnbc100n1p..."],
        ["description", zapRequestJson],
      ],
      content: "",
    };

    const signedZapReceipt = await signEventWithPrivateKey(
      zapReceiptEvent,
      zapServiceKeypair.privkey,
    );

    const result = verifyZapReceipt(signedZapReceipt, otherKeypair.pubkey);
    expect(result.valid).toBe(false);
    expect(result.error).toContain("Recipient pubkey mismatch");
  });
});
