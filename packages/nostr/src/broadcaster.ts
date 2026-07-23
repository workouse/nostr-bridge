/**
 * WebSocket Relay Broadcaster
 * Concurrent WebSocket publisher for delivering signed Nostr events to multiple relays.
 */

import type { SignedNostrEvent } from "./signer";

export interface RelayPublishResult {
  relay: string;
  success: boolean;
  message?: string;
  roundtripMs: number;
}

/**
 * Publishes a signed Nostr event to a single relay over WebSocket with timeout handling.
 */
export async function publishToRelay(
  relayUrl: string,
  event: SignedNostrEvent,
  timeoutMs = 5000,
): Promise<RelayPublishResult> {
  const startTime = Date.now();

  return new Promise<RelayPublishResult>((resolve) => {
    let ws: WebSocket | null = null;
    let timer: ReturnType<typeof setTimeout> | null = null;
    let settled = false;

    const cleanup = (): void => {
      if (timer) {
        clearTimeout(timer);
        timer = null;
      }
      if (ws) {
        try {
          ws.close();
        } catch {
          // Ignore close errors
        }
        ws = null;
      }
    };

    const finish = (success: boolean, message?: string): void => {
      if (settled) return;
      settled = true;
      const roundtripMs = Date.now() - startTime;
      cleanup();
      resolve({
        relay: relayUrl,
        success,
        message,
        roundtripMs,
      });
    };

    timer = setTimeout(() => {
      finish(false, `Publish operation timed out after ${timeoutMs}ms`);
    }, timeoutMs);

    if (!relayUrl.startsWith("wss://") && !relayUrl.startsWith("ws://")) {
      finish(
        false,
        "Invalid relay URL protocol: Must start with wss:// or ws://",
      );
      return;
    }

    try {
      ws = new WebSocket(relayUrl);

      ws.onopen = (): void => {
        if (!ws || ws.readyState !== WebSocket.OPEN) return;
        const msg = JSON.stringify(["EVENT", event]);
        ws.send(msg);
      };

      ws.onmessage = (eventMsg): void => {
        try {
          const data = JSON.parse(String(eventMsg.data));
          if (Array.isArray(data) && data[0] === "OK") {
            const [, eventId, isOk, reason] = data;
            if (eventId === event.id || !eventId) {
              finish(Boolean(isOk), reason ? String(reason) : undefined);
            }
          }
        } catch (_err) {
          // Non-OK frame, keep listening until timeout or OK
        }
      };

      ws.onerror = (err): void => {
        const errorMsg =
          err && typeof err === "object" && "message" in err
            ? String((err as { message: unknown }).message)
            : "WebSocket connection error";
        finish(false, errorMsg);
      };

      ws.onclose = (): void => {
        if (!settled) {
          finish(false, "WebSocket connection closed before acknowledgment");
        }
      };
    } catch (err) {
      const errorMsg = err instanceof Error ? err.message : String(err);
      finish(false, errorMsg);
    }
  });
}

/**
 * Concurrently broadcasts a signed Nostr event to multiple relay URLs.
 */
export async function broadcastToRelays(
  relayUrls: string[],
  event: SignedNostrEvent,
  timeoutMs = 5000,
): Promise<RelayPublishResult[]> {
  if (!relayUrls || relayUrls.length === 0) {
    return [];
  }

  // Deduplicate relay URLs
  const uniqueRelays = Array.from(new Set(relayUrls));

  const promises = uniqueRelays.map((relay) =>
    publishToRelay(relay, event, timeoutMs),
  );

  const results = await Promise.allSettled(promises);

  return results.map((res, idx) => {
    if (res.status === "fulfilled") {
      return res.value;
    }
    return {
      relay: uniqueRelays[idx],
      success: false,
      message: res.reason ? String(res.reason) : "Failed to execute publish",
      roundtripMs: 0,
    };
  });
}
