import type { D1Database, KVNamespace } from "@cloudflare/workers-types";

export interface Env {
  DB: D1Database;
  CACHE_KV: KVNamespace;
  ENCRYPTION_KEY: string;
  JWT_SECRET: string;
  SUPER_ADMIN_PUBKEYS?: string;
}

export type Variables = {
  userPubkey: string;
};

export interface AppEnv {
  Bindings: Env;
  Variables: Variables;
}
