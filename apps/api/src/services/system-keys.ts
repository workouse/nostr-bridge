import { generateEphemeralKeypair, type Keypair } from "@nostrbridge/nostr";
import type { Env } from "../types";

const SYSTEM_NIP46_KEY = "system:nip46_client_keypair";

export async function getSystemNip46Keypair(env: Env): Promise<Keypair> {
  // 1. Check D1 Database for persistent keypair
  if (env?.DB) {
    try {
      const row = await env.DB.prepare(
        `SELECT value FROM system_settings WHERE key = ?`,
      )
        .bind(SYSTEM_NIP46_KEY)
        .first<{ value: string }>();

      if (row && row.value) {
        return JSON.parse(row.value) as Keypair;
      }
    } catch (_err) {
      // Table fallback or query error
    }
  }

  // 2. Fallback check KV cache
  if (env?.CACHE_KV) {
    try {
      const cached = await env.CACHE_KV.get(SYSTEM_NIP46_KEY);
      if (cached) {
        const kp = JSON.parse(cached) as Keypair;
        // Backport to D1 if D1 is available
        if (env?.DB) {
          const now = new Date().toISOString();
          await env.DB.prepare(
            `INSERT INTO system_settings (key, value, created_at, updated_at)
             VALUES (?, ?, ?, ?)
             ON CONFLICT(key) DO UPDATE SET value = excluded.value, updated_at = excluded.updated_at`,
          )
            .bind(SYSTEM_NIP46_KEY, JSON.stringify(kp), now, now)
            .run()
            .catch(() => {});
        }
        return kp;
      }
    } catch (_err) {
      // KV fallback
    }
  }

  // 3. Generate new keypair and persist permanently in D1 Database
  const kp = generateEphemeralKeypair();
  const now = new Date().toISOString();

  if (env?.DB) {
    try {
      await env.DB.prepare(
        `INSERT INTO system_settings (key, value, created_at, updated_at)
         VALUES (?, ?, ?, ?)
         ON CONFLICT(key) DO UPDATE SET value = excluded.value, updated_at = excluded.updated_at`,
      )
        .bind(SYSTEM_NIP46_KEY, JSON.stringify(kp), now, now)
        .run();
    } catch (_err) {
      // D1 write error fallback
    }
  }

  if (env?.CACHE_KV) {
    try {
      await env.CACHE_KV.put(SYSTEM_NIP46_KEY, JSON.stringify(kp));
    } catch (_err) {
      // KV write error fallback
    }
  }

  return kp;
}
