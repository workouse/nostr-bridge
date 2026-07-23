import { describe, it, expect } from "vitest";
import {
  encryptNsec,
  decryptNsec,
  buildNip98Header,
  verifyNip98Header,
  generateEphemeralKeypair,
  signEventWithPrivateKey,
  buildNip46RequestPayload,
  parseNip46ResponsePayload,
  buildNip46EventTemplate,
} from "../index";
import { verifyEvent, getPublicKey } from "nostr-tools";

describe("Cryptography (AES-256-GCM)", () => {
  const secretKey =
    "0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef"; // 64 character hex (32 bytes)
  const testNsec =
    "nsec1hl5mhy73fl5mhy73fl5mhy73fl5mhy73fl5mhy73fl5mhy73fqws7vs";

  it("should encrypt and decrypt a string successfully", async () => {
    const { ciphertextHex, ivHex } = await encryptNsec(testNsec, secretKey);
    expect(ciphertextHex).toBeDefined();
    expect(ivHex).toBeDefined();
    expect(ivHex.length).toBe(24); // 12 bytes = 24 hex chars

    const decrypted = await decryptNsec(ciphertextHex, ivHex, secretKey);
    expect(decrypted).toBe(testNsec);
  });

  it("should fail to decrypt with incorrect key", async () => {
    const { ciphertextHex, ivHex } = await encryptNsec(testNsec, secretKey);
    const wrongKey =
      "abcdef0123456789abcdef0123456789abcdef0123456789abcdef0123456789";
    await expect(decryptNsec(ciphertextHex, ivHex, wrongKey)).rejects.toThrow();
  });

  it("should fail to decrypt with modified ciphertext", async () => {
    const { ciphertextHex, ivHex } = await encryptNsec(testNsec, secretKey);
    const modifiedCiphertext = ciphertextHex.slice(0, -2) + "00";
    await expect(
      decryptNsec(modifiedCiphertext, ivHex, secretKey),
    ).rejects.toThrow();
  });
});

describe("NIP-98 Request Authentication", () => {
  const { privkey, pubkey } = generateEphemeralKeypair();
  const url = "http://localhost:8787/api/v1/rules";
  const method = "POST";
  const body = JSON.stringify({ name: "GitHub Release Webhook", active: true });

  it("should build and verify a valid NIP-98 header", async () => {
    const authHeader = await buildNip98Header(url, method, privkey, body);
    expect(authHeader.startsWith("Nostr ")).toBe(true);

    const verification = await verifyNip98Header(authHeader, url, method, body);
    expect(verification.isValid).toBe(true);
    expect(verification.pubkey).toBe(pubkey);
    expect(verification.error).toBeUndefined();
  });

  it("should fail verification if url is mismatched", async () => {
    const authHeader = await buildNip98Header(url, method, privkey, body);
    const verification = await verifyNip98Header(
      authHeader,
      "http://localhost:8787/api/v1/other",
      method,
      body,
    );
    expect(verification.isValid).toBe(false);
    expect(verification.error).toContain("URL mismatch");
  });

  it("should fail verification if method is mismatched", async () => {
    const authHeader = await buildNip98Header(url, method, privkey, body);
    const verification = await verifyNip98Header(authHeader, url, "GET", body);
    expect(verification.isValid).toBe(false);
    expect(verification.error).toContain("Method mismatch");
  });

  it("should fail verification if body hash is mismatched", async () => {
    const authHeader = await buildNip98Header(url, method, privkey, body);
    const verification = await verifyNip98Header(
      authHeader,
      url,
      method,
      '{"different": "body"}',
    );
    expect(verification.isValid).toBe(false);
    expect(verification.error).toContain("Payload SHA-256 hash mismatch");
  });
});

describe("Nostr Event Signer & NIP-46 helpers", () => {
  it("should generate a valid 32-byte keypair", () => {
    const { pubkey, privkey } = generateEphemeralKeypair();
    expect(pubkey.length).toBe(64);
    expect(privkey.length).toBe(64);
    expect(
      getPublicKey(
        new Uint8Array(
          Array.from({ length: 32 }, (_, i) =>
            parseInt(privkey.substring(i * 2, i * 2 + 2), 16),
          ),
        ),
      ),
    ).toBe(pubkey);
  });

  it("should sign an event and return a cryptographically valid signed event", async () => {
    const { privkey, pubkey } = generateEphemeralKeypair();
    const unsignedEvent = {
      kind: 1,
      created_at: Math.floor(Date.now() / 1000),
      tags: [],
      content: "Hello, NostrBridge!",
    };

    const signed = await signEventWithPrivateKey(unsignedEvent, privkey);
    expect(signed.pubkey).toBe(pubkey);
    expect(signed.sig).toBeDefined();
    expect(signed.id).toBeDefined();
    expect(verifyEvent(signed)).toBe(true);
  });

  it("should serialize NIP-46 JSON-RPC request and responses correctly", () => {
    const method = "sign_event";
    const params = [{ kind: 1, content: "test" }];
    const payloadStr = buildNip46RequestPayload(method, params, "test-id-123");

    const parsedReq = JSON.parse(payloadStr);
    expect(parsedReq.id).toBe("test-id-123");
    expect(parsedReq.method).toBe(method);
    expect(parsedReq.params).toEqual(params);

    const responseStr = JSON.stringify({
      id: "test-id-123",
      result: "signed_event_sig_here",
    });
    const parsedRes = parseNip46ResponsePayload(responseStr);
    expect(parsedRes.id).toBe("test-id-123");
    expect(parsedRes.result).toBe("signed_event_sig_here");
    expect(parsedRes.error).toBeUndefined();
  });

  it("should construct NIP-46 event templates", () => {
    const signerPubkey = "signer_pubkey_hex";
    const encryptedContent = "encrypted_payload_bytes_or_string";

    const event = buildNip46EventTemplate(signerPubkey, encryptedContent);
    expect(event.kind).toBe(24133);
    expect(event.tags).toEqual([["p", signerPubkey]]);
    expect(event.content).toBe(encryptedContent);
  });
});
