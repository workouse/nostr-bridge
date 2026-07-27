/**
 * NIP-46 Nostr Connect Remote Signer Client
 * Handles construction, parsing, and WebSocket execution of remote signing RPC requests.
 */

import { nip04, nip44, getPublicKey } from "nostr-tools";
import {
  type UnsignedNostrEvent,
  type SignedNostrEvent,
  generateEphemeralKeypair,
  signEventWithPrivateKey,
  buildNip46RequestPayload,
  parseNip46ResponsePayload,
  buildNip46EventTemplate,
} from "./signer";

function hexToBytes(hex: string): Uint8Array {
  const cleanHex = hex.trim();
  const bytes = new Uint8Array(cleanHex.length / 2);
  for (let i = 0; i < bytes.length; i++) {
    bytes[i] = parseInt(cleanHex.substring(i * 2, i * 2 + 2), 16);
  }
  return bytes;
}

export interface Nip46ClientOptions {
  relayUrl?: string;
  relayUrls?: string[];
  remotePubkey: string;
  secret?: string;
  timeoutMs?: number;
  clientPrivkey?: string;
}

export function parseBunkerUri(bunkerUri: string): Nip46ClientOptions {
  const cleanUri = bunkerUri.trim();
  if (cleanUri.startsWith("nostr+walletconnect://")) {
    throw new Error(
      "The URL provided is a NIP-47 Nostr Wallet Connect (NWC) URI for Lightning payments, not a NIP-46 Bunker URI (bunker://...) for remote event signing.",
    );
  }
  if (
    !cleanUri.startsWith("bunker://") &&
    !cleanUri.startsWith("nostrconnect://")
  ) {
    throw new Error(
      "Invalid bunker URI format: must start with bunker:// or nostrconnect://",
    );
  }

  const pubkeyMatch = cleanUri.match(/([0-9a-fA-F]{64})/);
  if (!pubkeyMatch) {
    throw new Error(
      "Invalid bunker URI: remote pubkey must be a 64-character hex string",
    );
  }

  const remotePubkey = pubkeyMatch[1].toLowerCase();
  const queryIndex = cleanUri.indexOf("?");
  const queryString = queryIndex !== -1 ? cleanUri.slice(queryIndex + 1) : "";

  const searchParams = new URLSearchParams(queryString);
  const rawRelays = searchParams.getAll("relay");
  const relayUrls = rawRelays.filter(
    (r) => r.startsWith("wss://") || r.startsWith("ws://"),
  );

  if (relayUrls.length === 0) {
    throw new Error("Invalid bunker URI: missing 'relay' query parameter");
  }

  const secret = searchParams.get("secret") || undefined;

  return {
    remotePubkey,
    relayUrl: relayUrls[0],
    relayUrls,
    secret,
  };
}

export class Nip46Client {
  private relayUrls: string[];
  private remotePubkey: string;
  private secret?: string;

  constructor(options: Nip46ClientOptions) {
    this.relayUrls =
      options.relayUrls && options.relayUrls.length > 0
        ? options.relayUrls
        : options.relayUrl
          ? [options.relayUrl]
          : [];
    this.remotePubkey = options.remotePubkey;
    this.secret = options.secret;
  }

  public getRelayUrl(): string {
    return this.relayUrls[0] || "";
  }

  public getRelayUrls(): string[] {
    return this.relayUrls;
  }

  public getSecret(): string | undefined {
    return this.secret;
  }

  /**
   * Constructs the NIP-46 'sign_event' request JSON-RPC payload string.
   */
  public createSignEventPayload(event: UnsignedNostrEvent): string {
    const serializedEvent = JSON.stringify(event);
    return buildNip46RequestPayload("sign_event", [serializedEvent]);
  }

  /**
   * Constructs the NIP-46 'connect' request JSON-RPC payload string.
   */
  public createConnectPayload(secret: string): string {
    return buildNip46RequestPayload("connect", [this.remotePubkey, secret]);
  }

  /**
   * Builds the NIP-46 Kind 24133 event wrapper template for remote signing.
   */
  public createNip46EventWrapper(encryptedContent: string): UnsignedNostrEvent {
    return buildNip46EventTemplate(this.remotePubkey, encryptedContent);
  }

  /**
   * Parses incoming response payload from NIP-46 remote signer.
   */
  public parseSignEventResponse(responseJson: string): SignedNostrEvent {
    const parsed = parseNip46ResponsePayload(responseJson);
    if (parsed.error) {
      throw new Error(`NIP-46 remote signer error: ${parsed.error}`);
    }
    if (!parsed.result) {
      throw new Error("NIP-46 response returned empty result");
    }

    if (typeof parsed.result === "string") {
      return JSON.parse(parsed.result) as SignedNostrEvent;
    }

    return parsed.result as SignedNostrEvent;
  }
}

/**
 * Requests a Nostr event signature from a remote NIP-46 Bunker over WebSockets.
 * Supports multi-relay broadcasting, NIP-44 encryption, and NIP-46 connect handshakes.
 */
export async function requestNip46Signature(
  eventToSign: UnsignedNostrEvent,
  options: Nip46ClientOptions,
): Promise<SignedNostrEvent> {
  const { remotePubkey, secret, timeoutMs = 10000 } = options;
  const relayUrls =
    options.relayUrls && options.relayUrls.length > 0
      ? options.relayUrls
      : options.relayUrl
        ? [options.relayUrl]
        : [];

  if (relayUrls.length === 0) {
    throw new Error("NIP-46 client options missing relay URLs");
  }

  let ephemeralKeypair: { pubkey: string; privkey: string };
  if (options.clientPrivkey) {
    const cleanPriv = options.clientPrivkey.trim();
    const privBytes = hexToBytes(cleanPriv);
    const pubkey = getPublicKey(privBytes);
    ephemeralKeypair = { privkey: cleanPriv, pubkey };
  } else {
    ephemeralKeypair = generateEphemeralKeypair();
  }

  const ephemeralPrivBytes = hexToBytes(ephemeralKeypair.privkey);
  const conversationKey = nip44.getConversationKey(
    ephemeralPrivBytes,
    remotePubkey,
  );

  // 1. Prepare 'connect' event if secret is supplied
  let signedConnectEvent: SignedNostrEvent | null = null;
  const connectRpcId = Math.random().toString(36).substring(2, 11);
  if (secret) {
    const connectPayloadStr = buildNip46RequestPayload(
      "connect",
      [remotePubkey, secret],
      connectRpcId,
    );
    const encryptedConnect = nip44.encrypt(connectPayloadStr, conversationKey);
    const connectTemplate: UnsignedNostrEvent = {
      kind: 24133,
      created_at: Math.floor(Date.now() / 1000),
      tags: [["p", remotePubkey]],
      content: encryptedConnect,
    };
    signedConnectEvent = await signEventWithPrivateKey(
      connectTemplate,
      ephemeralKeypair.privkey,
    );
  }

  // 2. Prepare 'sign_event' event
  const rpcId = Math.random().toString(36).substring(2, 11);
  const rpcRequestStr = buildNip46RequestPayload(
    "sign_event",
    [JSON.stringify(eventToSign)],
    rpcId,
  );
  const encryptedSignContent = nip44.encrypt(rpcRequestStr, conversationKey);
  const reqEventTemplate: UnsignedNostrEvent = {
    kind: 24133,
    created_at: Math.floor(Date.now() / 1000),
    tags: [["p", remotePubkey]],
    content: encryptedSignContent,
  };
  const signedReqEvent = await signEventWithPrivateKey(
    reqEventTemplate,
    ephemeralKeypair.privkey,
  );

  return new Promise<SignedNostrEvent>((resolve, reject) => {
    const sockets: WebSocket[] = [];
    let timer: ReturnType<typeof setTimeout> | null = null;
    let settled = false;
    const subId = `nip46-${Math.random().toString(36).substring(2, 9)}`;

    const cleanup = (): void => {
      if (timer) {
        clearTimeout(timer);
        timer = null;
      }
      for (const ws of sockets) {
        try {
          if (ws.readyState === WebSocket.OPEN) {
            ws.send(JSON.stringify(["CLOSE", subId]));
          }
          ws.close();
        } catch {
          // ignore close errors
        }
      }
      sockets.length = 0;
    };

    const finishError = (errMessage: string): void => {
      if (settled) return;
      settled = true;
      cleanup();
      reject(new Error(`NIP-46 signing failed: ${errMessage}`));
    };

    const finishSuccess = (signed: SignedNostrEvent): void => {
      if (settled) return;
      settled = true;
      cleanup();
      resolve(signed);
    };

    timer = setTimeout(() => {
      finishError(`Remote signer timed out after ${timeoutMs}ms`);
    }, timeoutMs);

    let connectionErrors = 0;

    for (const url of relayUrls) {
      try {
        const ws = new WebSocket(url);
        sockets.push(ws);

        ws.onopen = (): void => {
          if (ws.readyState !== WebSocket.OPEN) return;
          ws.send(
            JSON.stringify([
              "REQ",
              subId,
              { kinds: [24133], "#p": [ephemeralKeypair.pubkey] },
            ]),
          );

          if (signedConnectEvent) {
            ws.send(JSON.stringify(["EVENT", signedConnectEvent]));
          }
          ws.send(JSON.stringify(["EVENT", signedReqEvent]));
        };

        ws.onmessage = (msgEvt): void => {
          try {
            const data = JSON.parse(String(msgEvt.data));
            if (Array.isArray(data) && data[0] === "EVENT" && data[2]) {
              const respEvent = data[2];
              if (
                respEvent.kind === 24133 &&
                respEvent.pubkey === remotePubkey
              ) {
                let decryptedPayload: string;
                try {
                  decryptedPayload = nip44.decrypt(
                    respEvent.content,
                    conversationKey,
                  );
                } catch (_nip44Err) {
                  decryptedPayload = nip04.decrypt(
                    ephemeralPrivBytes,
                    remotePubkey,
                    respEvent.content,
                  );
                }
                const nip46Resp = parseNip46ResponsePayload(decryptedPayload);
                if (nip46Resp.id === rpcId || !nip46Resp.id) {
                  if (nip46Resp.error) {
                    finishError(nip46Resp.error);
                    return;
                  }
                  if (nip46Resp.result) {
                    const resultObj =
                      typeof nip46Resp.result === "string"
                        ? JSON.parse(nip46Resp.result)
                        : nip46Resp.result;
                    finishSuccess(resultObj as SignedNostrEvent);
                  }
                }
              }
            }
          } catch (_err) {
            // Keep listening for valid response until timeout
          }
        };

        ws.onerror = (): void => {
          connectionErrors++;
          if (connectionErrors >= relayUrls.length && !settled) {
            finishError("All relay WebSocket connections failed");
          }
        };
      } catch (_err) {
        connectionErrors++;
        if (connectionErrors >= relayUrls.length && !settled) {
          finishError("Failed to initialize relay WebSocket connections");
        }
      }
    }
  });
}

