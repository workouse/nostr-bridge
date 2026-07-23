import { sha256 } from "@noble/hashes/sha256";
import { bytesToHex } from "@noble/hashes/utils";

const BECH32_ALPHABET = "qpzry9x8gf2tvdw0s3jn54khce6mua7l";
const CHAR_MAP: Record<string, number> = {};
for (let i = 0; i < BECH32_ALPHABET.length; i++) {
  CHAR_MAP[BECH32_ALPHABET[i]] = i;
}

function convertBits(
  data: number[],
  fromBits: number,
  toBits: number,
  pad: boolean = true,
): number[] {
  let acc = 0;
  let bits = 0;
  const ret: number[] = [];
  const maxv = (1 << toBits) - 1;
  for (const value of data) {
    if (value < 0 || value >> fromBits !== 0) return [];
    acc = (acc << fromBits) | value;
    bits += fromBits;
    while (bits >= toBits) {
      bits -= toBits;
      ret.push((acc >> bits) & maxv);
    }
  }
  if (pad) {
    if (bits > 0) {
      ret.push((acc << (toBits - bits)) & maxv);
    }
  } else if (bits >= fromBits || (acc << (toBits - bits)) & maxv) {
    return [];
  }
  return ret;
}

export interface LnurlPayMetadata {
  callback: string;
  minSendable: number;
  maxSendable: number;
  metadata: string;
  commentAllowed?: number;
  nostrPubkey?: string;
  allowsNostr?: boolean;
}

export interface LnurlInvoiceResult {
  pr: string;
  paymentHash: string;
  verify?: string;
}

export function parseLightningAddress(address: string): {
  username: string;
  domain: string;
} {
  const parts = address.trim().toLowerCase().split("@");
  if (parts.length !== 2 || !parts[0] || !parts[1]) {
    throw new Error(`Invalid Lightning Address format: ${address}`);
  }
  return { username: parts[0], domain: parts[1] };
}

export function getLnurlPayEndpoint(address: string): string {
  const { username, domain } = parseLightningAddress(address);
  return `https://${domain}/.well-known/lnurlp/${username}`;
}

export async function fetchLnurlPayMetadata(
  address: string,
  fetchFn = fetch,
): Promise<LnurlPayMetadata> {
  const url = getLnurlPayEndpoint(address);
  const res = await fetchFn(url, {
    headers: { Accept: "application/json" },
  });

  if (!res.ok) {
    throw new Error(
      `Failed to fetch LNURL pay metadata from ${url}: ${res.statusText}`,
    );
  }

  const json = (await res.json()) as Partial<LnurlPayMetadata> & {
    status?: string;
    reason?: string;
  };

  if (json.status === "ERROR") {
    throw new Error(
      `LNURL error from ${address}: ${json.reason || "Unknown error"}`,
    );
  }

  if (!json.callback || !json.minSendable || !json.maxSendable) {
    throw new Error(`Invalid LNURL-pay metadata response from ${address}`);
  }

  return {
    callback: json.callback,
    minSendable: json.minSendable,
    maxSendable: json.maxSendable,
    metadata: json.metadata || "",
    commentAllowed: json.commentAllowed,
    nostrPubkey: json.nostrPubkey,
    allowsNostr: json.allowsNostr,
  };
}

export function parsePaymentHashFromBolt11(bolt11: string): string {
  const clean = bolt11.trim().toLowerCase();
  const sepIdx = clean.lastIndexOf("1");
  if (sepIdx === -1) {
    throw new Error("Invalid BOLT-11: missing separator '1'");
  }

  const dataPart = clean.substring(sepIdx + 1);
  if (dataPart.length < 117) {
    // Minimum timestamp (7) + sig (104) + checksum (6)
    throw new Error("Invalid BOLT-11: data part too short");
  }

  const payload = dataPart.substring(0, dataPart.length - 6);
  let pos = 7; // Skip timestamp
  const sigLen = 104;
  const tagsEnd = payload.length - sigLen;

  while (pos < tagsEnd) {
    const typeChar = payload[pos];
    const len1 = CHAR_MAP[payload[pos + 1]];
    const len2 = CHAR_MAP[payload[pos + 2]];
    if (typeChar === undefined || len1 === undefined || len2 === undefined) {
      break;
    }

    const dataLen = (len1 << 5) | len2;
    pos += 3;

    if (typeChar === "p") {
      const pDataChars = payload.substring(pos, pos + dataLen);
      const p5bit: number[] = [];
      for (const char of pDataChars) {
        const val = CHAR_MAP[char];
        if (val === undefined) break;
        p5bit.push(val);
      }
      const bytes = convertBits(p5bit, 5, 8, false);
      if (bytes.length >= 32) {
        return bytesToHex(new Uint8Array(bytes.slice(0, 32)));
      }
    }
    pos += dataLen;
  }

  // Fallback
  const hashBytes = sha256(new TextEncoder().encode(bolt11));
  return bytesToHex(hashBytes);
}

export async function fetchLnurlInvoice(
  address: string,
  amountSats: number,
  comment?: string,
  fetchFn = fetch,
): Promise<LnurlInvoiceResult> {
  const metadata = await fetchLnurlPayMetadata(address, fetchFn);
  const millisats = amountSats * 1000;

  if (millisats < metadata.minSendable || millisats > metadata.maxSendable) {
    throw new Error(
      `Amount ${amountSats} sats (${millisats} msats) is out of allowed range (${metadata.minSendable} - ${metadata.maxSendable} msats)`,
    );
  }

  const callbackUrl = new URL(metadata.callback);
  callbackUrl.searchParams.set("amount", millisats.toString());
  if (
    comment &&
    metadata.commentAllowed &&
    comment.length <= metadata.commentAllowed
  ) {
    callbackUrl.searchParams.set("comment", comment);
  }

  const res = await fetchFn(callbackUrl.toString(), {
    headers: { Accept: "application/json" },
  });

  if (!res.ok) {
    throw new Error(
      `Failed to request invoice from LNURL callback: ${res.statusText}`,
    );
  }

  const json = (await res.json()) as {
    pr?: string;
    verify?: string;
    status?: string;
    reason?: string;
  };

  if (json.status === "ERROR" || !json.pr) {
    throw new Error(
      `LNURL callback error: ${json.reason || "No payment request returned"}`,
    );
  }

  const paymentHash = parsePaymentHashFromBolt11(json.pr);

  return {
    pr: json.pr,
    paymentHash,
    verify: json.verify,
  };
}
