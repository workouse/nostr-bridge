import { apiRequest, getFullApiUrl, setStoredToken } from "./api";
import type { User } from "@nostrbridge/shared";

export function hasNip07Extension(): boolean {
  return typeof window !== "undefined" && Boolean(window.nostr);
}

export interface AuthLoginResponse {
  success: boolean;
  token: string;
  user: User;
}

export async function loginWithNostrExtension(): Promise<AuthLoginResponse> {
  if (!hasNip07Extension() || !window.nostr) {
    throw new Error(
      "No NIP-07 Nostr extension (Alby, nos2x, Amber) detected in your browser.",
    );
  }

  // 1. Get pubkey from NIP-07 extension
  const pubkey = await window.nostr.getPublicKey();
  if (!pubkey) {
    throw new Error("Failed to retrieve public key from extension.");
  }

  // 2. Build NIP-98 HTTP Auth Event (Kind 27235)
  const loginUrl = getFullApiUrl("/api/v1/auth/login");
  const unsignedEvent = {
    kind: 27235,
    created_at: Math.floor(Date.now() / 1000),
    tags: [
      ["u", loginUrl],
      ["method", "POST"],
    ],
    content: "",
    pubkey,
  };

  // 3. Request cryptographic signature from extension
  const signedEvent = await window.nostr.signEvent(unsignedEvent);

  // 4. Encode as NIP-98 Authorization header
  const authHeaderValue = `Nostr ${btoa(JSON.stringify(signedEvent))}`;

  // 5. Send login request to backend (with both Authorization header and body payload fallback)
  const res = await apiRequest<AuthLoginResponse>("/api/v1/auth/login", {
    method: "POST",
    headers: {
      Authorization: authHeaderValue,
    },
    body: JSON.stringify({
      authHeader: authHeaderValue,
      event: signedEvent,
    }),
  });

  if (res.success && res.token) {
    setStoredToken(res.token);
  }

  return res;
}
