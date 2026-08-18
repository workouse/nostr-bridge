import { SimplePool, nip19 } from "nostr-tools";

export interface NostrUserProfile {
  pubkey: string;
  npub: string;
  name?: string;
  display_name?: string;
  nip05?: string;
  picture?: string;
  about?: string;
  banner?: string;
  lud16?: string;
}

export interface Nip51List {
  id: string;
  kind: number;
  title: string;
  dTag?: string;
  items: Array<{ tag: string; value: string }>;
  relays: string[];
}

const DEFAULT_PROFILE_RELAYS = [
  "wss://purplepag.es",
  "wss://relay.damus.io",
  "wss://nos.lol",
  "wss://relay.nostr.band",
];

export async function fetchNostrProfile(
  pubkey: string,
  customRelays?: string[],
): Promise<NostrUserProfile | null> {
  const pool = new SimplePool();
  const relays =
    customRelays && customRelays.length > 0
      ? customRelays
      : DEFAULT_PROFILE_RELAYS;
  let npub = pubkey;

  try {
    npub = nip19.npubEncode(pubkey);
  } catch (_e) {
    // Keep pubkey if npub conversion fails
  }

  try {
    const event = await pool.get(relays, {
      kinds: [0],
      authors: [pubkey],
    });

    pool.close(relays);

    if (!event || !event.content) {
      return { pubkey, npub };
    }

    const parsed = JSON.parse(event.content) as Record<string, unknown>;

    return {
      pubkey,
      npub,
      name: typeof parsed.name === "string" ? parsed.name : undefined,
      display_name:
        typeof parsed.display_name === "string"
          ? parsed.display_name
          : undefined,
      nip05: typeof parsed.nip05 === "string" ? parsed.nip05 : undefined,
      picture: typeof parsed.picture === "string" ? parsed.picture : undefined,
      about: typeof parsed.about === "string" ? parsed.about : undefined,
      banner: typeof parsed.banner === "string" ? parsed.banner : undefined,
      lud16: typeof parsed.lud16 === "string" ? parsed.lud16 : undefined,
    };
  } catch (_err) {
    pool.close(relays);
    return { pubkey, npub };
  }
}

export async function fetchUserNip51Lists(
  pubkey: string,
  customRelays?: string[],
): Promise<Nip51List[]> {
  const pool = new SimplePool();
  const relays =
    customRelays && customRelays.length > 0
      ? customRelays
      : DEFAULT_PROFILE_RELAYS;

  try {
    // Kinds: 10000 (Mutes), 10001 (Pins), 10002 (Relay List / NIP-65), 10003 (Bookmarks), 10004 (Communities), 30000 (People), 30001 (Bookmarks), 30002 (Relays)
    const listKinds = [10000, 10001, 10002, 10003, 10004, 30000, 30001, 30002];
    const events = await pool.querySync(relays, {
      kinds: listKinds,
      authors: [pubkey],
    });

    pool.close(relays);

    return events.map((evt) => {
      const dTag = evt.tags.find((t) => t[0] === "d")?.[1];
      const titleTag = evt.tags.find(
        (t) => t[0] === "title" || t[0] === "name",
      )?.[1];

      let title = titleTag || dTag || `NIP-51 List (Kind ${evt.kind})`;
      if (evt.kind === 10002) title = "Relay List (NIP-65)";
      if (evt.kind === 10003) title = "Bookmarks List";
      if (evt.kind === 10000) title = "Mute List";
      if (evt.kind === 10001) title = "Pin List";

      const items = evt.tags
        .filter(
          (t) =>
            t.length >= 2 &&
            t[0] !== "d" &&
            t[0] !== "title" &&
            t[0] !== "name",
        )
        .map((t) => ({ tag: t[0], value: t[1] }));

      const relayUrls = evt.tags
        .filter((t) => t[0] === "r" || t[0] === "relay")
        .map((t) => t[1]);

      return {
        id: evt.id,
        kind: evt.kind,
        title,
        dTag,
        items,
        relays: relayUrls,
      };
    });
  } catch (_err) {
    pool.close(relays);
    return [];
  }
}

export function normalizeRelayUrl(rawUrl: string): string | null {
  if (!rawUrl || typeof rawUrl !== "string") return null;
  let formatted = rawUrl.trim();
  if (!formatted) return null;

  if (formatted.includes("://")) {
    if (!formatted.startsWith("wss://") && !formatted.startsWith("ws://")) {
      return null;
    }
  } else {
    formatted = `wss://${formatted}`;
  }

  try {
    const parsed = new URL(formatted);
    if (parsed.protocol !== "wss:" && parsed.protocol !== "ws:") {
      return null;
    }
    const cleanPath = parsed.pathname.replace(/\/+$/, "");
    return `${parsed.protocol}//${parsed.host}${cleanPath}`;
  } catch (_e) {
    return null;
  }
}

export async function fetchNip05Relays(
  nip05Identifier: string,
  expectedPubkey?: string,
): Promise<string[]> {
  if (!nip05Identifier || typeof nip05Identifier !== "string") return [];

  let name = "_";
  let domain = nip05Identifier.trim();

  if (domain.includes("@")) {
    const parts = domain.split("@");
    name = parts[0] || "_";
    domain = parts[1] || "";
  }

  if (!domain) return [];

  const url = `https://${domain}/.well-known/nostr.json?name=${encodeURIComponent(name)}`;

  try {
    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), 5000);

    const res = await fetch(url, {
      signal: controller.signal,
      headers: { Accept: "application/json" },
    });
    clearTimeout(timeoutId);

    if (!res.ok) return [];

    const json = (await res.json()) as {
      names?: Record<string, string>;
      relays?: Record<string, string[]>;
    };

    let targetPubkey = expectedPubkey;
    if (!targetPubkey && json.names) {
      const matchKey = Object.keys(json.names).find(
        (k) => k.toLowerCase() === name.toLowerCase(),
      );
      if (matchKey) {
        targetPubkey = json.names[matchKey];
      }
    }

    const rawRelays: string[] = [];
    if (json.relays) {
      if (targetPubkey && Array.isArray(json.relays[targetPubkey])) {
        rawRelays.push(...json.relays[targetPubkey]);
      } else {
        for (const relayList of Object.values(json.relays)) {
          if (Array.isArray(relayList)) {
            rawRelays.push(...relayList);
          }
        }
      }
    }

    const normalizedList: string[] = [];
    for (const r of rawRelays) {
      const norm = normalizeRelayUrl(r);
      if (norm && !normalizedList.includes(norm)) {
        normalizedList.push(norm);
      }
    }

    return normalizedList;
  } catch (_err) {
    return [];
  }
}

export interface UserRelayResolutionResult {
  relays: string[];
  source: "nip05_and_nip65" | "nip65" | "nip05" | "fallback";
  nip05?: string;
  nip05Relays: string[];
  nip65Relays: string[];
}

export async function resolveUserDefaultRelays(
  pubkey: string,
  customRelays?: string[],
): Promise<UserRelayResolutionResult> {
  const [profile, nip51Lists] = await Promise.all([
    fetchNostrProfile(pubkey, customRelays),
    fetchUserNip51Lists(pubkey, customRelays),
  ]);

  let nip05Relays: string[] = [];
  if (profile?.nip05) {
    nip05Relays = await fetchNip05Relays(profile.nip05, pubkey);
  }

  const nip65Relays: string[] = [];
  for (const list of nip51Lists) {
    if (list.relays && list.relays.length > 0) {
      for (const r of list.relays) {
        const norm = normalizeRelayUrl(r);
        if (norm && !nip65Relays.includes(norm)) {
          nip65Relays.push(norm);
        }
      }
    }
  }

  const combinedRelays: string[] = [];
  for (const r of [...nip05Relays, ...nip65Relays]) {
    const norm = normalizeRelayUrl(r);
    if (norm && !combinedRelays.includes(norm)) {
      combinedRelays.push(norm);
    }
  }

  let source: UserRelayResolutionResult["source"] = "fallback";
  if (nip05Relays.length > 0 && nip65Relays.length > 0) {
    source = "nip05_and_nip65";
  } else if (nip05Relays.length > 0) {
    source = "nip05";
  } else if (nip65Relays.length > 0) {
    source = "nip65";
  }

  const finalRelays =
    combinedRelays.length > 0 ? combinedRelays : DEFAULT_PROFILE_RELAYS;

  return {
    relays: finalRelays,
    source,
    nip05: profile?.nip05,
    nip05Relays,
    nip65Relays,
  };
}
