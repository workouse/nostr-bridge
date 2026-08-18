import { generateSecretKey, getPublicKey, finalizeEvent } from "nostr-tools";

function bytesToHex(bytes: Uint8Array): string {
  return Array.from(bytes)
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");
}

function hexToBytes(hex: string): Uint8Array {
  const cleanHex = hex.trim();
  const bytes = new Uint8Array(cleanHex.length / 2);
  for (let i = 0; i < bytes.length; i++) {
    bytes[i] = parseInt(cleanHex.substring(i * 2, i * 2 + 2), 16);
  }
  return bytes;
}

export interface Keypair {
  pubkey: string;
  privkey: string;
}

export function generateEphemeralKeypair(): Keypair {
  const privKeyBytes = generateSecretKey();
  const privkey = bytesToHex(privKeyBytes);
  const pubkey = getPublicKey(privKeyBytes);
  return { pubkey, privkey };
}

export interface UnsignedNostrEvent {
  kind: number;
  created_at: number;
  tags: string[][];
  content: string;
}

export interface SignedNostrEvent extends UnsignedNostrEvent {
  id: string;
  pubkey: string;
  sig: string;
}

export async function signEventWithPrivateKey(
  event: UnsignedNostrEvent,
  privkeyHex: string,
): Promise<SignedNostrEvent> {
  const privkeyBytes = hexToBytes(privkeyHex);
  const signed = finalizeEvent(event, privkeyBytes);
  return signed as SignedNostrEvent;
}

// NIP-46 JSON-RPC Client Helper Interfaces
export interface Nip46Request {
  id: string;
  method: string;
  params: unknown[];
}

export interface Nip46Response {
  id: string;
  result?: unknown;
  error?: string;
}

export function buildNip46RequestPayload(
  method: string,
  params: unknown[],
  id: string = Math.random().toString(36).substring(2, 11),
): string {
  const payload: Nip46Request = {
    id,
    method,
    params,
  };
  return JSON.stringify(payload);
}

export function parseNip46ResponsePayload(payloadStr: string): Nip46Response {
  try {
    const payload = JSON.parse(payloadStr);
    if (!payload.id) {
      throw new Error('NIP-46 response payload missing "id"');
    }
    return {
      id: payload.id,
      result: payload.result,
      error: payload.error,
    };
  } catch (err: unknown) {
    const errorMessage = err instanceof Error ? err.message : String(err);
    return {
      id: "",
      error: errorMessage || "Failed to parse NIP-46 response",
    };
  }
}

export function buildNip46EventTemplate(
  signerPubkey: string,
  encryptedContent: string,
): UnsignedNostrEvent {
  return {
    kind: 24133,
    created_at: Math.floor(Date.now() / 1000),
    tags: [["p", signerPubkey]],
    content: encryptedContent,
  };
}

import { nip19, nip59 } from "nostr-tools";
import { decryptNsec } from "./crypto";
import { parseBunkerUri, requestNip46Signature } from "./nip46Client";

export interface RuleSigningConfig {
  signing_type: "EPHEMERAL" | "USER_NSEC" | "NIP_46" | "BOT_ACCOUNT";
  encrypted_nsec?: string | null;
  bot_privkey?: string | null;
  bot_pubkey?: string | null;
  bot_account_id?: string | null;
  encrypted_bot_privkey?: string | null;
  nip46_bunker_uri?: string | null;
}

export async function signRuleEvent(
  event: UnsignedNostrEvent,
  config: RuleSigningConfig,
  encryptionKey?: string,
): Promise<SignedNostrEvent> {
  if (config.signing_type === "EPHEMERAL") {
    let privkey = config.bot_privkey;
    if (!privkey) {
      const kp = generateEphemeralKeypair();
      privkey = kp.privkey;
    }
    return signEventWithPrivateKey(event, privkey);
  }

  if (config.signing_type === "USER_NSEC") {
    if (!config.encrypted_nsec) {
      throw new Error("Rule relies on USER_NSEC but encrypted_nsec is missing");
    }
    if (!encryptionKey) {
      throw new Error("System ENCRYPTION_KEY is required to decrypt nsec");
    }

    let encPayload: { ciphertextHex: string; ivHex: string };
    try {
      encPayload = JSON.parse(config.encrypted_nsec);
    } catch {
      throw new Error("Invalid encrypted_nsec JSON structure");
    }

    let rawKey = await decryptNsec(
      encPayload.ciphertextHex,
      encPayload.ivHex,
      encryptionKey,
    );

    let privkeyHex = rawKey.trim();
    if (privkeyHex.startsWith("nsec1")) {
      const decoded = nip19.decode(privkeyHex);
      if (decoded.type !== "nsec") {
        throw new Error("Decrypted string is not a valid nsec");
      }
      privkeyHex = bytesToHex(decoded.data);
    }

    try {
      const signed = await signEventWithPrivateKey(event, privkeyHex);
      return signed;
    } finally {
      // Best-effort overwrite transient key in memory
      rawKey = "";
      privkeyHex = "";
    }
  }

  if (config.signing_type === "BOT_ACCOUNT") {
    if (!config.encrypted_bot_privkey) {
      throw new Error(
        "Rule relies on BOT_ACCOUNT but encrypted_bot_privkey is missing",
      );
    }
    if (!encryptionKey) {
      throw new Error(
        "System ENCRYPTION_KEY is required to decrypt bot account private key",
      );
    }

    let encPayload: { ciphertextHex: string; ivHex: string };
    try {
      encPayload = JSON.parse(config.encrypted_bot_privkey);
    } catch {
      throw new Error("Invalid encrypted_bot_privkey JSON structure");
    }

    let rawKey = await decryptNsec(
      encPayload.ciphertextHex,
      encPayload.ivHex,
      encryptionKey,
    );

    let privkeyHex = rawKey.trim();
    if (privkeyHex.startsWith("nsec1")) {
      const decoded = nip19.decode(privkeyHex);
      if (decoded.type !== "nsec") {
        throw new Error("Decrypted bot key is not a valid nsec");
      }
      privkeyHex = bytesToHex(decoded.data);
    }

    try {
      const signed = await signEventWithPrivateKey(event, privkeyHex);
      return signed;
    } finally {
      rawKey = "";
      privkeyHex = "";
    }
  }

  if (config.signing_type === "NIP_46") {
    if (!config.nip46_bunker_uri) {
      throw new Error("Rule relies on NIP_46 but nip46_bunker_uri is missing");
    }
    const options = parseBunkerUri(config.nip46_bunker_uri);
    if (config.bot_privkey) {
      options.clientPrivkey = config.bot_privkey;
    }
    return requestNip46Signature(event, options);
  }

  throw new Error(`Unsupported signing_type: ${config.signing_type}`);
}

export function parseRecipientPubkey(receiverInput: string): string {
  const cleanInput = receiverInput.trim();
  if (!cleanInput) {
    throw new Error("Receiver npub or hex pubkey is required for NIP-17 DM");
  }

  if (cleanInput.startsWith("npub1")) {
    try {
      const decoded = nip19.decode(cleanInput);
      if (decoded.type !== "npub") {
        throw new Error("Invalid npub format");
      }
      return decoded.data as string;
    } catch (err) {
      throw new Error(
        `Invalid receiver npub: ${err instanceof Error ? err.message : String(err)}`,
      );
    }
  }

  if (/^[0-9a-fA-F]{64}$/.test(cleanInput)) {
    return cleanInput.toLowerCase();
  }

  throw new Error(
    `Invalid receiver format '${cleanInput}': Must be a valid npub (npub1...) or 64-character hex pubkey`,
  );
}

export async function createNip17DirectMessageEvent(
  compiledContent: string,
  receiverInput: string,
  config: RuleSigningConfig,
  encryptionKey?: string,
): Promise<SignedNostrEvent> {
  const recipientPubkey = parseRecipientPubkey(receiverInput);

  let senderPrivkeyHex = "";
  if (config.signing_type === "EPHEMERAL") {
    if (!config.bot_privkey) {
      const kp = generateEphemeralKeypair();
      senderPrivkeyHex = kp.privkey;
    } else {
      senderPrivkeyHex = config.bot_privkey;
    }
  } else if (config.signing_type === "USER_NSEC") {
    if (!config.encrypted_nsec) {
      throw new Error("Rule relies on USER_NSEC but encrypted_nsec is missing");
    }
    if (!encryptionKey) {
      throw new Error("System ENCRYPTION_KEY is required to decrypt nsec");
    }
    const encPayload = JSON.parse(config.encrypted_nsec);
    const rawKey = await decryptNsec(
      encPayload.ciphertextHex,
      encPayload.ivHex,
      encryptionKey,
    );
    let keyHex = rawKey.trim();
    if (keyHex.startsWith("nsec1")) {
      const decoded = nip19.decode(keyHex);
      keyHex = bytesToHex(decoded.data as Uint8Array);
    }
    senderPrivkeyHex = keyHex;
  } else if (config.signing_type === "BOT_ACCOUNT") {
    if (!config.encrypted_bot_privkey) {
      throw new Error(
        "Rule relies on BOT_ACCOUNT but encrypted_bot_privkey is missing",
      );
    }
    if (!encryptionKey) {
      throw new Error(
        "System ENCRYPTION_KEY is required to decrypt bot account private key",
      );
    }
    const encPayload = JSON.parse(config.encrypted_bot_privkey);
    const rawKey = await decryptNsec(
      encPayload.ciphertextHex,
      encPayload.ivHex,
      encryptionKey,
    );
    let keyHex = rawKey.trim();
    if (keyHex.startsWith("nsec1")) {
      const decoded = nip19.decode(keyHex);
      keyHex = bytesToHex(decoded.data as Uint8Array);
    }
    senderPrivkeyHex = keyHex;
  } else if (config.signing_type === "NIP_46") {
    // For NIP-46: Seal and Gift Wrap using ephemeral keypair wrapper
    const ephemeralKp = generateEphemeralKeypair();
    senderPrivkeyHex = ephemeralKp.privkey;
  }

  const senderPrivkeyBytes = hexToBytes(senderPrivkeyHex);

  const rumor: UnsignedNostrEvent = {
    kind: 14,
    created_at: Math.floor(Date.now() / 1000),
    tags: [["p", recipientPubkey]],
    content: compiledContent,
  };

  const wrappedEvent = nip59.wrapEvent(
    rumor as any,
    senderPrivkeyBytes,
    recipientPubkey,
  );
  return wrappedEvent as unknown as SignedNostrEvent;
}
