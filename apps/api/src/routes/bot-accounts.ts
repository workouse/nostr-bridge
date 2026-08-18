import { Hono } from "hono";
import {
  generateEphemeralKeypair,
  encryptNsec,
  nip19,
} from "@nostrbridge/nostr";
import { CreateBotAccountInputSchema } from "@nostrbridge/shared";
import type { AppEnv } from "../types";
import { requireAuth } from "../middleware/auth";

export const botAccountsRouter = new Hono<AppEnv>();

// Apply authentication middleware to all bot account routes
botAccountsRouter.use("*", requireAuth);

// GET /api/v1/bot-accounts - List all bot accounts owned by user
botAccountsRouter.get("/", async (c) => {
  const userPubkey = c.get("userPubkey");

  const { results } = await c.env.DB.prepare(
    "SELECT id, user_pubkey, name, bot_pubkey, bot_npub, created_at, updated_at FROM bot_accounts WHERE user_pubkey = ? ORDER BY created_at DESC",
  )
    .bind(userPubkey)
    .all<Record<string, unknown>>();

  return c.json({
    success: true,
    bot_accounts: results,
  });
});

// POST /api/v1/bot-accounts - Create a dedicated bot account
botAccountsRouter.post("/", async (c) => {
  const userPubkey = c.get("userPubkey");
  const body = await c.req.json();
  const input = CreateBotAccountInputSchema.parse(body);

  // Generate new keypair for dedicated bot account
  const kp = generateEphemeralKeypair();
  const botNpub = nip19.npubEncode(kp.pubkey);
  const encResult = await encryptNsec(kp.privkey, c.env.ENCRYPTION_KEY);
  const encryptedBotPrivkey = JSON.stringify(encResult);

  const id = crypto.randomUUID();
  const now = new Date().toISOString();

  await c.env.DB.prepare(
    `INSERT INTO bot_accounts (id, user_pubkey, name, bot_pubkey, bot_npub, encrypted_bot_privkey, created_at, updated_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
  )
    .bind(
      id,
      userPubkey,
      input.name.trim(),
      kp.pubkey,
      botNpub,
      encryptedBotPrivkey,
      now,
      now,
    )
    .run();

  const createdAccount = await c.env.DB.prepare(
    "SELECT id, user_pubkey, name, bot_pubkey, bot_npub, created_at, updated_at FROM bot_accounts WHERE id = ?",
  )
    .bind(id)
    .first<Record<string, unknown>>();

  if (!createdAccount) {
    return c.json(
      {
        success: false,
        error: "Failed to retrieve bot account after creation",
      },
      500,
    );
  }

  return c.json(
    {
      success: true,
      bot_account: createdAccount,
    },
    201,
  );
});

// DELETE /api/v1/bot-accounts/:id - Delete a bot account
botAccountsRouter.delete("/:id", async (c) => {
  const userPubkey = c.get("userPubkey");
  const id = c.req.param("id");

  const account = await c.env.DB.prepare(
    "SELECT id FROM bot_accounts WHERE id = ? AND user_pubkey = ?",
  )
    .bind(id, userPubkey)
    .first();

  if (!account) {
    return c.json({ success: false, error: "Bot account not found" }, 404);
  }

  // Check if bot account is in use by any webhook rule
  const usageCountResult = await c.env.DB.prepare(
    "SELECT COUNT(*) as count FROM rules WHERE bot_account_id = ? AND user_pubkey = ?",
  )
    .bind(id, userPubkey)
    .first<{ count: number }>();

  const usageCount = usageCountResult?.count || 0;
  if (usageCount > 0) {
    return c.json(
      {
        success: false,
        error: `Cannot delete bot account because it is currently in use by ${usageCount} webhook rule(s). Please reassign or delete those rules first.`,
      },
      400,
    );
  }

  await c.env.DB.prepare(
    "DELETE FROM bot_accounts WHERE id = ? AND user_pubkey = ?",
  )
    .bind(id, userPubkey)
    .run();

  return c.json({
    success: true,
    message: "Bot account deleted successfully",
  });
});
