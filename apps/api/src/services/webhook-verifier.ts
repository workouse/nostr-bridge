/**
 * Webhook Secret & Signature Verification Service
 * Edge-compatible (Cloudflare Workers WebCrypto) signature and token verifiers.
 */
import type { WebhookProvider } from "@nostrbridge/shared";

/**
 * Constant-time string equality check to prevent timing attacks.
 */
export function timingSafeEqual(a: string, b: string): boolean {
  // Always iterate over the full length of the longer string to avoid leaking
  // length information via a timing side-channel (early return on length mismatch).
  const maxLen = Math.max(a.length, b.length);
  let result = a.length ^ b.length; // Non-zero when lengths differ
  for (let i = 0; i < maxLen; i++) {
    // Use 0 for out-of-bounds positions so the loop always runs maxLen times
    result |= (a.charCodeAt(i) || 0) ^ (b.charCodeAt(i) || 0);
  }
  return result === 0;
}

/**
 * Helper to compute HMAC SHA-256 signature as Hex string.
 */
async function computeHmacSha256Hex(
  secret: string,
  data: string,
): Promise<string> {
  const encoder = new TextEncoder();
  const keyData = encoder.encode(secret);
  const key = await crypto.subtle.importKey(
    "raw",
    keyData,
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign"],
  );
  const signatureArrayBuffer = await crypto.subtle.sign(
    "HMAC",
    key,
    encoder.encode(data),
  );

  const hashArray = Array.from(new Uint8Array(signatureArrayBuffer));
  return hashArray.map((b) => b.toString(16).padStart(2, "0")).join("");
}

/**
 * Helper to compute HMAC SHA-256 signature as Base64 string.
 */
async function computeHmacSha256Base64(
  secret: string,
  data: string,
): Promise<string> {
  const encoder = new TextEncoder();
  const keyData = encoder.encode(secret);
  const key = await crypto.subtle.importKey(
    "raw",
    keyData,
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign"],
  );
  const signatureArrayBuffer = await crypto.subtle.sign(
    "HMAC",
    key,
    encoder.encode(data),
  );

  const uint8 = new Uint8Array(signatureArrayBuffer);
  let binary = "";
  for (let i = 0; i < uint8.byteLength; i++) {
    binary += String.fromCharCode(uint8[i]);
  }
  return btoa(binary);
}

/**
 * Helper to verify Svix / Resend Webhook Signatures.
 */
async function verifySvixSignature(
  secret: string,
  rawBody: string,
  headers: Record<string, string | undefined>,
): Promise<{ valid: boolean; reason?: string }> {
  const getHeader = (name: string): string | undefined => {
    const lower = name.toLowerCase();
    for (const [k, v] of Object.entries(headers)) {
      if (k.toLowerCase() === lower) return v;
    }
    return undefined;
  };

  const msgId = getHeader("svix-id");
  const timestamp = getHeader("svix-timestamp");
  const signatureHeader = getHeader("svix-signature");

  if (!msgId || !timestamp || !signatureHeader) {
    return {
      valid: false,
      reason:
        "Missing required Svix signature headers (svix-id, svix-timestamp, svix-signature)",
    };
  }

  let secretKeyBytes: Uint8Array;
  const cleanedSecret = secret.startsWith("whsec_") ? secret.slice(6) : secret;
  try {
    const binary = atob(cleanedSecret);
    secretKeyBytes = Uint8Array.from(binary, (c) => c.charCodeAt(0));
  } catch (_err) {
    secretKeyBytes = new TextEncoder().encode(secret);
  }

  const key = await crypto.subtle.importKey(
    "raw",
    secretKeyBytes as unknown as BufferSource,
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign"],
  );

  const signedPayload = `${msgId}.${timestamp}.${rawBody}`;
  const signatureArrayBuffer = await crypto.subtle.sign(
    "HMAC",
    key,
    new TextEncoder().encode(signedPayload),
  );

  const uint8 = new Uint8Array(signatureArrayBuffer);
  let binary = "";
  for (let i = 0; i < uint8.byteLength; i++) {
    binary += String.fromCharCode(uint8[i]);
  }
  const expectedBase64 = btoa(binary);
  const expectedSig = `v1,${expectedBase64}`;

  const incomingSigs = signatureHeader.split(" ");
  for (const sig of incomingSigs) {
    if (timingSafeEqual(expectedSig, sig.trim())) {
      return { valid: true };
    }
  }

  return { valid: false, reason: "Svix signature mismatch" };
}

export interface VerificationRequest {
  provider: WebhookProvider;
  secret: string;
  rawBody: string;
  headers: Record<string, string | undefined>;
  queryParams: Record<string, string | undefined>;
}

export async function verifyWebhookSignature(
  req: VerificationRequest,
): Promise<{ valid: boolean; reason?: string }> {
  const { provider, secret, rawBody, headers, queryParams } = req;
  const spec = provider.secretVerification;

  if (!secret) {
    return { valid: true };
  }

  // Helper case-insensitive header lookup
  const getHeader = (name?: string): string | undefined => {
    if (!name) return undefined;
    const lowerName = name.toLowerCase();
    for (const [k, v] of Object.entries(headers)) {
      if (k.toLowerCase() === lowerName) return v;
    }
    return undefined;
  };

  switch (spec.type) {
    case "HMAC_SHA256": {
      const headerVal = getHeader(spec.headerName || "X-Hub-Signature-256");
      if (!headerVal) {
        return {
          valid: false,
          reason: `Missing signature header ${spec.headerName || "X-Hub-Signature-256"}`,
        };
      }
      const expectedHex = await computeHmacSha256Hex(secret, rawBody);
      const incomingHex = headerVal.startsWith("sha256=")
        ? headerVal.slice(7)
        : headerVal;
      const match = timingSafeEqual(
        expectedHex.toLowerCase(),
        incomingHex.toLowerCase(),
      );
      return match
        ? { valid: true }
        : { valid: false, reason: "HMAC-SHA256 signature mismatch" };
    }

    case "HMAC_SHA256_BASE64": {
      const headerVal = getHeader(spec.headerName || "X-Shopify-Hmac-Sha256");
      if (!headerVal) {
        return {
          valid: false,
          reason: `Missing signature header ${spec.headerName || "X-Shopify-Hmac-Sha256"}`,
        };
      }
      const expectedBase64 = await computeHmacSha256Base64(secret, rawBody);
      const match = timingSafeEqual(expectedBase64, headerVal.trim());
      return match
        ? { valid: true }
        : { valid: false, reason: "HMAC-SHA256 Base64 signature mismatch" };
    }

    case "STRIPE_SIGNATURE": {
      const headerVal = getHeader("Stripe-Signature");
      if (!headerVal) {
        return { valid: false, reason: "Missing Stripe-Signature header" };
      }

      // Parse timestamp t= and signature v1=
      const parts = headerVal.split(",");
      let timestamp = "";
      let v1Sig = "";
      for (const part of parts) {
        const [k, v] = part.trim().split("=");
        if (k === "t") timestamp = v;
        if (k === "v1") v1Sig = v;
      }

      if (!timestamp || !v1Sig) {
        return { valid: false, reason: "Malformed Stripe-Signature header" };
      }

      const signedPayload = `${timestamp}.${rawBody}`;
      const expectedHex = await computeHmacSha256Hex(secret, signedPayload);
      const match = timingSafeEqual(
        expectedHex.toLowerCase(),
        v1Sig.toLowerCase(),
      );
      return match
        ? { valid: true }
        : { valid: false, reason: "Stripe signature mismatch" };
    }

    case "TWITCH_EVENTSUB": {
      const msgId = getHeader("Twitch-Eventsub-Message-Id");
      const timestamp = getHeader("Twitch-Eventsub-Message-Timestamp");
      const signature = getHeader("Twitch-Eventsub-Message-Signature");

      if (!msgId || !timestamp || !signature) {
        return {
          valid: false,
          reason: "Missing required Twitch EventSub signature headers",
        };
      }

      const message = `${msgId}${timestamp}${rawBody}`;
      const expectedHex = await computeHmacSha256Hex(secret, message);
      const expectedSig = `sha256=${expectedHex}`;
      const match = timingSafeEqual(
        expectedSig.toLowerCase(),
        signature.toLowerCase(),
      );
      return match
        ? { valid: true }
        : { valid: false, reason: "Twitch EventSub signature mismatch" };
    }

    case "SVIX_SIGNATURE": {
      return verifySvixSignature(secret, rawBody, headers);
    }

    case "QUERY_TOKEN": {
      const paramName = spec.queryParam || "secret";
      const token = queryParams[paramName];
      if (!token) {
        return {
          valid: false,
          reason: `Missing secret token query parameter '${paramName}'`,
        };
      }
      const match =
        timingSafeEqual(secret, token) ||
        timingSafeEqual(secret, token.replace(/ /g, "+"));
      return match
        ? { valid: true }
        : { valid: false, reason: "Secret token query parameter mismatch" };
    }

    case "BEARER_TOKEN": {
      const authHeader = getHeader("Authorization");
      if (!authHeader || !authHeader.startsWith("Bearer ")) {
        return {
          valid: false,
          reason: "Missing or invalid Bearer authorization header",
        };
      }
      const token = authHeader.slice(7).trim();
      const match =
        timingSafeEqual(secret, token) ||
        timingSafeEqual(secret, token.replace(/ /g, "+"));
      return match
        ? { valid: true }
        : { valid: false, reason: "Bearer token mismatch" };
    }

    case "HEADER_TOKEN":
    default: {
      const headerName = spec.headerName || "X-Webhook-Secret";
      const headerToken = getHeader(headerName);
      const queryToken = spec.queryParam
        ? queryParams[spec.queryParam]
        : queryParams.secret;
      const incomingToken = headerToken || queryToken;

      if (!incomingToken) {
        if (getHeader("svix-signature")) {
          return verifySvixSignature(secret, rawBody, headers);
        }
        return {
          valid: false,
          reason: `Missing secret token header (${headerName}) or query param`,
        };
      }

      const match =
        timingSafeEqual(secret, incomingToken) ||
        timingSafeEqual(secret, incomingToken.replace(/ /g, "+"));

      if (match) {
        return { valid: true };
      }

      if (getHeader("svix-signature")) {
        const svixResult = await verifySvixSignature(secret, rawBody, headers);
        if (svixResult.valid) return svixResult;
      }

      return { valid: false, reason: "Webhook secret token mismatch" };
    }
  }
}
