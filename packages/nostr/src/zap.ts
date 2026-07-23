import { verifyEvent } from "nostr-tools";
import { sha256 } from "@noble/hashes/sha256";
import { bytesToHex } from "@noble/hashes/utils";
import type { SignedNostrEvent } from "./signer";

export interface VerifyZapReceiptResult {
  valid: boolean;
  error?: string;
  recipientPubkey?: string;
  bolt11?: string;
  descriptionHash?: string;
}

export function computeSha256Hex(text: string): string {
  const bytes = new TextEncoder().encode(text);
  return bytesToHex(sha256(bytes));
}

/**
 * Verifies a Kind 9735 Zap Receipt event according to NIP-57.
 */
export function verifyZapReceipt(
  event: SignedNostrEvent,
  expectedRecipientPubkey?: string,
): VerifyZapReceiptResult {
  // 1. Verify event kind is 9735
  if (event.kind !== 9735) {
    return {
      valid: false,
      error: `Invalid event kind ${event.kind}; expected Kind 9735 Zap Receipt`,
    };
  }

  // 2. Verify Nostr signature
  const isValidSignature = verifyEvent(
    event as Parameters<typeof verifyEvent>[0],
  );
  if (!isValidSignature) {
    return {
      valid: false,
      error: "Invalid Nostr signature for Kind 9735 Zap Receipt event",
    };
  }

  // 3. Extract required tags ('p', 'bolt11', 'description')
  const pTag = event.tags.find((t) => t[0] === "p");
  const bolt11Tag = event.tags.find((t) => t[0] === "bolt11");
  const descriptionTag = event.tags.find((t) => t[0] === "description");

  if (!pTag || !pTag[1]) {
    return {
      valid: false,
      error: "Missing required 'p' recipient tag in Zap Receipt",
    };
  }

  if (!bolt11Tag || !bolt11Tag[1]) {
    return {
      valid: false,
      error: "Missing required 'bolt11' invoice tag in Zap Receipt",
    };
  }

  if (!descriptionTag || !descriptionTag[1]) {
    return {
      valid: false,
      error:
        "Missing required 'description' Zap Request JSON tag in Zap Receipt",
    };
  }

  const recipientPubkey = pTag[1];
  if (
    expectedRecipientPubkey &&
    recipientPubkey.toLowerCase() !== expectedRecipientPubkey.toLowerCase()
  ) {
    return {
      valid: false,
      error: `Recipient pubkey mismatch; expected ${expectedRecipientPubkey}, got ${recipientPubkey}`,
    };
  }

  // 4. Validate description JSON (Kind 9734 Zap Request event)
  let descriptionHash = "";
  try {
    const zapRequest = JSON.parse(descriptionTag[1]);
    if (!zapRequest || zapRequest.kind !== 9734) {
      return {
        valid: false,
        error:
          "Description tag does not contain a valid Kind 9734 Zap Request event",
      };
    }
    descriptionHash = computeSha256Hex(descriptionTag[1]);
  } catch (_err) {
    return {
      valid: false,
      error: "Failed to parse Zap Request JSON in description tag",
    };
  }

  return {
    valid: true,
    recipientPubkey,
    bolt11: bolt11Tag[1],
    descriptionHash,
  };
}
