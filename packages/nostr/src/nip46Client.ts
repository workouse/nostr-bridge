/**
 * NIP-46 Nostr Connect Remote Signer Client
 * Handles construction and parsing of remote signing RPC requests.
 */

import {
  type UnsignedNostrEvent,
  type SignedNostrEvent,
  buildNip46RequestPayload,
  parseNip46ResponsePayload,
  buildNip46EventTemplate,
} from "./signer";

export interface Nip46ClientOptions {
  relayUrl: string;
  remotePubkey: string;
  secret?: string;
  timeoutMs?: number;
}

export class Nip46Client {
  private relayUrl: string;
  private remotePubkey: string;
  private secret?: string;

  constructor(options: Nip46ClientOptions) {
    this.relayUrl = options.relayUrl;
    this.remotePubkey = options.remotePubkey;
    this.secret = options.secret;
  }

  public getRelayUrl(): string {
    return this.relayUrl;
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
