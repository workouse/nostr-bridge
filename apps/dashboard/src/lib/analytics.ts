/**
 * Universal Traffic, Referral & Event Tracking Engine for GA4
 */

export interface AttributionData {
  traffic_source: string;
  traffic_medium: string;
  traffic_campaign?: string;
  traffic_content?: string;
  traffic_term?: string;
  ref_code?: string;
  is_ph_user: boolean;
  referrer_url: string;
  landing_page: string;
  first_seen_at: string;
  last_seen_at: string;
}

declare global {
  interface Window {
    dataLayer?: unknown[];
    gtag?: (...args: unknown[]) => void;
  }
}

const STORAGE_KEY = "nostrbridge_attribution";
const COOKIE_NAME = "nostrbridge_ref";

function getCookie(name: string): string | null {
  if (typeof document === "undefined") return null;
  const value = `; ${document.cookie}`;
  const parts = value.split(`; ${name}=`);
  if (parts.length === 2) return parts.pop()?.split(";").shift() || null;
  return null;
}

function setCookie(name: string, value: string, days = 30): void {
  if (typeof document === "undefined") return;
  const date = new Date();
  date.setTime(date.getTime() + days * 24 * 60 * 60 * 1000);
  const expires = `; expires=${date.toUTCString()}`;
  const domain = window.location.hostname.includes("workouse.com")
    ? "; domain=.workouse.com"
    : "";
  document.cookie = `${name}=${encodeURIComponent(value)}${expires}${domain}; path=/; SameSite=Lax`;
}

export function getStoredAttribution(): AttributionData | null {
  if (typeof window === "undefined") return null;

  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) {
      return JSON.parse(raw) as AttributionData;
    }
  } catch (_e) {
    // Fallback to cookie
  }

  const cookieVal = getCookie(COOKIE_NAME);
  if (cookieVal) {
    try {
      return JSON.parse(decodeURIComponent(cookieVal)) as AttributionData;
    } catch (_e) {
      // Ignore parse error
    }
  }

  return null;
}

export function saveAttribution(data: AttributionData): void {
  if (typeof window === "undefined") return;
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(data));
  } catch (_e) {
    // Ignore storage error
  }
  setCookie(COOKIE_NAME, JSON.stringify(data));
}

/**
 * Parses current URL and document.referrer to capture and persist acquisition channel details.
 */
export function initAttribution(): AttributionData {
  if (typeof window === "undefined") {
    return {
      traffic_source: "direct",
      traffic_medium: "none",
      is_ph_user: false,
      referrer_url: "",
      landing_page: "",
      first_seen_at: new Date().toISOString(),
      last_seen_at: new Date().toISOString(),
    };
  }

  const existing = getStoredAttribution();
  const searchParams = new URLSearchParams(window.location.search);

  const utmSource = searchParams.get("utm_source");
  const utmMedium = searchParams.get("utm_medium");
  const utmCampaign = searchParams.get("utm_campaign");
  const utmContent = searchParams.get("utm_content");
  const utmTerm = searchParams.get("utm_term");

  const refParam = searchParams.get("ref");
  const phRefParam = searchParams.get("ph_ref");
  const refCodeParam =
    searchParams.get("ref_code") ||
    searchParams.get("code") ||
    searchParams.get("promo");

  const referrer = document.referrer || "";
  const nowIso = new Date().toISOString();

  let detectedSource = utmSource || refParam || "";
  let detectedMedium = utmMedium || "";

  // Helper referral parser
  if (!detectedSource && referrer) {
    try {
      const refUrl = new URL(referrer);
      const host = refUrl.hostname.toLowerCase();
      if (host.includes("producthunt.com")) {
        detectedSource = "producthunt";
        detectedMedium = "referral";
      } else if (
        host.includes("t.co") ||
        host.includes("twitter.com") ||
        host.includes("x.com")
      ) {
        detectedSource = "twitter";
        detectedMedium = "social";
      } else if (host.includes("github.com")) {
        detectedSource = "github";
        detectedMedium = "referral";
      } else if (host.includes("google.com")) {
        detectedSource = "google";
        detectedMedium = "organic";
      } else if (host.includes("nostr")) {
        detectedSource = "nostr";
        detectedMedium = "social";
      } else if (host !== window.location.hostname) {
        detectedSource = host;
        detectedMedium = "referral";
      }
    } catch (_e) {
      // Invalid URL in referrer
    }
  }

  // Fallback to direct
  if (!detectedSource) {
    detectedSource = existing?.traffic_source || "direct";
    detectedMedium = existing?.traffic_medium || "none";
  }

  // Determine Product Hunt user status
  const isPh =
    existing?.is_ph_user ||
    detectedSource.toLowerCase().includes("producthunt") ||
    refParam?.toLowerCase() === "producthunt" ||
    phRefParam === "true" ||
    refCodeParam?.toUpperCase() === "PH1000";

  const updated: AttributionData = {
    traffic_source: detectedSource,
    traffic_medium: detectedMedium,
    traffic_campaign: utmCampaign || existing?.traffic_campaign || undefined,
    traffic_content: utmContent || existing?.traffic_content || undefined,
    traffic_term: utmTerm || existing?.traffic_term || undefined,
    ref_code: refCodeParam || existing?.ref_code || undefined,
    is_ph_user: isPh,
    referrer_url: referrer || existing?.referrer_url || "",
    landing_page: existing?.landing_page || window.location.href,
    first_seen_at: existing?.first_seen_at || nowIso,
    last_seen_at: nowIso,
  };

  saveAttribution(updated);

  // Sync to GA4 user properties
  if (typeof window.gtag === "function") {
    window.gtag("set", "user_properties", {
      traffic_source: updated.traffic_source,
      traffic_medium: updated.traffic_medium,
      traffic_campaign: updated.traffic_campaign || "none",
      ref_code: updated.ref_code || "none",
      is_ph_user: updated.is_ph_user ? "true" : "false",
    });
  }

  return updated;
}

/**
 * Fires a type-safe GA4 event enriched with attribution context.
 */
export function trackEvent(
  eventName: string,
  eventParams: Record<string, unknown> = {},
): void {
  if (typeof window === "undefined") return;

  const attr = getStoredAttribution() || initAttribution();

  const payload: Record<string, unknown> = {
    traffic_source: attr.traffic_source,
    traffic_medium: attr.traffic_medium,
    is_ph_user: attr.is_ph_user,
    ...(attr.traffic_campaign
      ? { traffic_campaign: attr.traffic_campaign }
      : {}),
    ...(attr.ref_code ? { ref_code: attr.ref_code } : {}),
    ...eventParams,
  };

  if (typeof window.gtag === "function") {
    window.gtag("event", eventName, payload);
  } else {
    window.dataLayer = window.dataLayer || [];
    window.dataLayer.push({
      event: eventName,
      ...payload,
    });
  }
}

/**
 * Sets GA4 User ID and user properties upon user authentication.
 */
export function setGAUser(pubkey: string): void {
  if (typeof window === "undefined" || !pubkey) return;

  const attr = getStoredAttribution();

  if (typeof window.gtag === "function") {
    window.gtag("config", "G-6PXT8SZFMF", {
      user_id: pubkey,
      user_properties: {
        pubkey_prefix: pubkey.substring(0, 8),
        is_ph_user: attr?.is_ph_user ? "true" : "false",
        traffic_source: attr?.traffic_source || "direct",
      },
    });
  }
}
