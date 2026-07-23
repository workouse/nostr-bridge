import { finalizeEvent, verifyEvent } from "nostr-tools";

// Helper to convert hex string to Uint8Array
function hexToBytes(hex: string): Uint8Array {
  const cleanHex = hex.trim();
  const bytes = new Uint8Array(cleanHex.length / 2);
  for (let i = 0; i < bytes.length; i++) {
    bytes[i] = parseInt(cleanHex.substring(i * 2, i * 2 + 2), 16);
  }
  return bytes;
}

// Helper to compute sha256 hex string of a body
async function sha256(content: string): Promise<string> {
  const msgUint8 = new TextEncoder().encode(content);
  const hashBuffer = await crypto.subtle.digest("SHA-256", msgUint8);
  const hashArray = Array.from(new Uint8Array(hashBuffer));
  return hashArray.map((b) => b.toString(16).padStart(2, "0")).join("");
}

export async function buildNip98Header(
  url: string,
  method: string,
  privkeyHex: string,
  body?: string,
): Promise<string> {
  const tags: string[][] = [
    ["u", url],
    ["method", method.toUpperCase()],
  ];

  if (body !== undefined) {
    const payloadHash = await sha256(body);
    tags.push(["payload", payloadHash]);
  }

  const unsignedEvent = {
    kind: 27235,
    created_at: Math.floor(Date.now() / 1000),
    tags,
    content: "",
  };

  const privkeyBytes = hexToBytes(privkeyHex);
  const signedEvent = finalizeEvent(unsignedEvent, privkeyBytes);
  const jsonStr = JSON.stringify(signedEvent);

  // Safe base64 encoding (UTF-8 safe via TextEncoder/atob/btoa)
  const encoded = btoa(
    Array.from(new TextEncoder().encode(jsonStr))
      .map((b) => String.fromCharCode(b))
      .join(""),
  );

  return `Nostr ${encoded}`;
}

export async function verifyNip98Header(
  authHeader: string,
  expectedUrl: string,
  expectedMethod: string,
  body?: string,
): Promise<{ isValid: boolean; pubkey?: string; error?: string }> {
  if (!authHeader.startsWith("Nostr ")) {
    return {
      isValid: false,
      error: 'Authorization header must start with "Nostr "',
    };
  }

  const base64Part = authHeader.substring(6).trim();
  let eventJson: string;
  try {
    const binary = atob(base64Part);
    const bytes = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i++) {
      bytes[i] = binary.charCodeAt(i);
    }
    eventJson = new TextDecoder().decode(bytes);
  } catch (_err) {
    return {
      isValid: false,
      error: "Invalid base64 encoding in authorization header",
    };
  }

  interface NostrEvent {
    id: string;
    pubkey: string;
    created_at: number;
    kind: number;
    tags: string[][];
    content: string;
    sig: string;
  }

  let event: NostrEvent;
  try {
    event = JSON.parse(eventJson) as NostrEvent;
  } catch (_err) {
    return {
      isValid: false,
      error: "Invalid JSON payload in authorization header",
    };
  }

  // Validate basic fields
  if (event.kind !== 27235) {
    return { isValid: false, error: "Invalid event kind, must be 27235" };
  }

  // Validate clock skew (60 seconds)
  const now = Math.floor(Date.now() / 1000);
  if (Math.abs(event.created_at - now) > 60) {
    return { isValid: false, error: "Timestamp is too far off" };
  }

  // Validate Nostr event cryptographic signature
  const isSignatureValid = verifyEvent(event);
  if (!isSignatureValid) {
    return { isValid: false, error: "Cryptographic signature is invalid" };
  }

  // Validate tags
  const urlTag = event.tags.find((t: string[]) => t[0] === "u");
  const methodTag = event.tags.find((t: string[]) => t[0] === "method");

  if (!urlTag || !urlTag[1]) {
    return { isValid: false, error: 'Missing "u" (URL) tag' };
  }

  if (!methodTag || !methodTag[1]) {
    return { isValid: false, error: 'Missing "method" tag' };
  }

  // Helper functions to parse and normalize URLs for NIP-98 verification
  const getPathname = (u: string): string => {
    try {
      return new URL(u).pathname.replace(/\/$/, "");
    } catch (_err) {
      return u.replace(/\/$/, "");
    }
  };

  const getOrigin = (u: string): string => {
    try {
      return new URL(u).origin.toLowerCase();
    } catch (_err) {
      return "";
    }
  };

  const isLocalOrigin = (origin: string): boolean => {
    return (
      origin.includes("localhost") ||
      origin.includes("127.0.0.1") ||
      origin.includes("[::1]")
    );
  };

  const actualPath = getPathname(urlTag[1]);
  const expectedPath = getPathname(expectedUrl);
  const actualOrigin = getOrigin(urlTag[1]);
  const expectedOrigin = getOrigin(expectedUrl);

  const isPathMatch = actualPath === expectedPath;
  const isOriginMatch =
    actualOrigin === expectedOrigin ||
    (isLocalOrigin(actualOrigin) && isLocalOrigin(expectedOrigin));

  if (!isPathMatch || !isOriginMatch) {
    return {
      isValid: false,
      error: `URL mismatch. Expected: ${expectedUrl}, Got: ${urlTag[1]}`,
    };
  }

  if (methodTag[1].toUpperCase() !== expectedMethod.toUpperCase()) {
    return {
      isValid: false,
      error: `Method mismatch. Expected: ${expectedMethod.toUpperCase()}, Got: ${methodTag[1].toUpperCase()}`,
    };
  }

  // Validate payload body if tag is present or if body is supplied
  const payloadTag = event.tags.find((t: string[]) => t[0] === "payload");
  if (payloadTag && payloadTag[1]) {
    if (body === undefined) {
      return {
        isValid: false,
        error: "Request body is missing but payload hash was verified",
      };
    }
    const computedHash = await sha256(body);
    if (payloadTag[1] !== computedHash) {
      return { isValid: false, error: "Payload SHA-256 hash mismatch" };
    }
  }

  return { isValid: true, pubkey: event.pubkey };
}
