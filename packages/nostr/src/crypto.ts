// Cryptography utilities for AES-256-GCM encryption/decryption of user nsecs
// Using native Web Crypto API for environment-agnostic edge execution.

function hexToBytes(hex: string): Uint8Array {
  const cleanHex = hex.trim();
  if (cleanHex.length % 2 !== 0) {
    throw new Error("Invalid hex string length");
  }
  const bytes = new Uint8Array(cleanHex.length / 2);
  for (let i = 0; i < bytes.length; i++) {
    bytes[i] = parseInt(cleanHex.substring(i * 2, i * 2 + 2), 16);
  }
  return bytes;
}

function bytesToHex(bytes: Uint8Array): string {
  return Array.from(bytes)
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");
}

function base64ToBytes(base64: string): Uint8Array {
  const binaryString = atob(base64);
  const bytes = new Uint8Array(binaryString.length);
  for (let i = 0; i < binaryString.length; i++) {
    bytes[i] = binaryString.charCodeAt(i);
  }
  return bytes;
}

function getSecretKeyBytes(secret: string): Uint8Array {
  const cleanSecret = secret.trim();
  // A 256-bit key is 32 bytes. Hex representation is 64 characters.
  if (cleanSecret.length === 64 && /^[0-9a-fA-F]+$/.test(cleanSecret)) {
    return hexToBytes(cleanSecret);
  }
  // Otherwise, attempt base64 decoding
  try {
    const bytes = base64ToBytes(cleanSecret);
    if (bytes.length === 32) {
      return bytes;
    }
  } catch (_err) {
    // Fallback to text encoder if not valid base64, but throw error if length is invalid
  }

  const rawBytes = new TextEncoder().encode(cleanSecret);
  if (rawBytes.length === 32) {
    return rawBytes;
  }

  throw new Error(
    "ENCRYPTION_KEY must be a 256-bit key (32 bytes raw, 64 hex characters, or 44 base64 characters)",
  );
}

async function importKey(secretKeyHexOrBase64: string): Promise<CryptoKey> {
  const keyBytes = getSecretKeyBytes(secretKeyHexOrBase64);
  return crypto.subtle.importKey(
    "raw",
    keyBytes as unknown as ArrayBuffer,
    { name: "AES-GCM" },
    false,
    ["encrypt", "decrypt"],
  );
}

export async function encryptNsec(
  nsec: string,
  secretKeyHexOrBase64: string,
): Promise<{ ciphertextHex: string; ivHex: string }> {
  const cryptoKey = await importKey(secretKeyHexOrBase64);
  const iv = crypto.getRandomValues(new Uint8Array(12)); // 96-bit IV is standard for GCM
  const data = new TextEncoder().encode(nsec);

  const encryptedBuffer = await crypto.subtle.encrypt(
    {
      name: "AES-GCM",
      iv: iv as unknown as ArrayBuffer,
    },
    cryptoKey,
    data as unknown as ArrayBuffer,
  );

  return {
    ciphertextHex: bytesToHex(new Uint8Array(encryptedBuffer)),
    ivHex: bytesToHex(iv),
  };
}

export async function decryptNsec(
  encryptedHex: string,
  ivHex: string,
  secretKeyHexOrBase64: string,
): Promise<string> {
  const cryptoKey = await importKey(secretKeyHexOrBase64);
  const iv = hexToBytes(ivHex);
  const ciphertext = hexToBytes(encryptedHex);

  const decryptedBuffer = await crypto.subtle.decrypt(
    {
      name: "AES-GCM",
      iv: iv as unknown as ArrayBuffer,
    },
    cryptoKey,
    ciphertext as unknown as ArrayBuffer,
  );

  return new TextDecoder().decode(decryptedBuffer);
}
