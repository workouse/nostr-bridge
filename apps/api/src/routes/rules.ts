import { Hono } from "hono";
import { z } from "zod";
import {
  encryptNsec,
  generateEphemeralKeypair,
  nip19,
} from "@nostrbridge/nostr";
import {
  SigningTypeSchema,
  PostTypeSchema,
  isSubscriptionActive,
  type User,
  type Rule,
} from "@nostrbridge/shared";
import type { AppEnv } from "../types";
import { requireAuth } from "../middleware/auth";
import { getSystemNip46Keypair } from "../services/system-keys";

export const rulesRouter = new Hono<AppEnv>();

// Public endpoint for fetching system NIP-46 client public key
rulesRouter.get("/system-nip46-pubkey", async (c) => {
  const systemKp = await getSystemNip46Keypair(c.env);
  const npub = nip19.npubEncode(systemKp.pubkey);
  return c.json({
    success: true,
    pubkey: systemKp.pubkey,
    npub,
  });
});

// Apply auth middleware to all remaining rule management routes
rulesRouter.use("*", requireAuth);

const CreateRuleInputSchema = z.object({
  name: z.string().min(1, "Name must not be empty").max(100),
  signing_type: SigningTypeSchema,
  nsec: z.string().optional(),
  template: z.string().min(1, "Template is required"),
  condition_filter: z.string().nullable().optional(),
  target_relays: z
    .array(z.string().url("Must be a valid relay websocket URL"))
    .min(1, "At least one target relay is required"),
  provider: z.string().default("custom"),
  webhook_secret: z.string().nullable().optional(),
  post_type: PostTypeSchema.optional().default("NOTE"),
  nip51_list_id: z.string().nullable().optional(),
  nip46_bunker_uri: z.string().nullable().optional(),
  bot_account_id: z.string().nullable().optional(),
  receiver_npub: z.string().nullable().optional(),
  active: z.boolean().default(true),
});

const UpdateRuleInputSchema = CreateRuleInputSchema.partial();

// Helper to sanitize rule DB record before returning to client (hide private keys & encrypted nsec)
function sanitizeRule(rule: Record<string, unknown>): Record<string, unknown> {
  const target_relays =
    typeof rule.target_relays === "string"
      ? JSON.parse(rule.target_relays)
      : rule.target_relays;

  const sanitized: Record<string, unknown> = {
    ...rule,
    target_relays,
    active: Boolean(rule.active),
  };

  delete sanitized["bot_privkey"];
  delete sanitized["encrypted_nsec"];

  return sanitized;
}

// GET /api/v1/rules - List all rules for authenticated user
rulesRouter.get("/", async (c) => {
  const userPubkey = c.get("userPubkey");

  const { results } = await c.env.DB.prepare(
    "SELECT * FROM rules WHERE user_pubkey = ? ORDER BY created_at DESC",
  )
    .bind(userPubkey)
    .all<Record<string, unknown>>();

  const rules = results.map(sanitizeRule);

  return c.json({
    success: true,
    rules,
  });
});

// POST /api/v1/rules - Create a new rule
rulesRouter.post("/", async (c) => {
  const userPubkey = c.get("userPubkey");
  const body = await c.req.json();
  const input = CreateRuleInputSchema.parse(body);

  // Fetch user to check subscription tier limits
  let user = await c.env.DB.prepare("SELECT * FROM users WHERE pubkey = ?")
    .bind(userPubkey)
    .first<User>();

  if (!user) {
    // If user record doesn't exist yet, insert default FREE user
    const now = new Date().toISOString();
    await c.env.DB.prepare(
      `INSERT INTO users (pubkey, credit_balance, subscription_tier, total_shares_count, total_endpoints_count, created_at, updated_at)
       VALUES (?, 0, 'FREE', 0, 0, ?, ?)`,
    )
      .bind(userPubkey, now, now)
      .run();

    user = await c.env.DB.prepare("SELECT * FROM users WHERE pubkey = ?")
      .bind(userPubkey)
      .first<User>();
  }

  if (!user) {
    return c.json({ success: false, error: "User account not found" }, 500);
  }

  // Tier validation check
  const activePremium = isSubscriptionActive(user);

  if (
    (!activePremium && user.subscription_tier === "FREE") ||
    (user.subscription_tier === "PREMIUM" && !activePremium)
  ) {
    if (user.total_endpoints_count >= 2) {
      return c.json(
        {
          success: false,
          error:
            "Free tier limit reached. You can create a maximum of 2 webhook endpoints.",
        },
        403,
      );
    }
  } else if (activePremium && user.total_endpoints_count >= 10) {
    return c.json(
      {
        success: false,
        error:
          "Premium tier limit reached. You can create a maximum of 10 webhook endpoints.",
      },
      403,
    );
  }

  if (user.subscription_tier === "PAY_GO" && user.credit_balance < 100) {
    return c.json(
      {
        success: false,
        error:
          "Insufficient balance. Creating a new webhook endpoint on Pay-Go requires at least 100 sats.",
      },
      403,
    );
  }

  // Signing setup
  let encryptedNsec: string | null = null;
  let botPubkey: string | null = null;
  let botPrivkey: string | null = null;

  if (input.signing_type === "EPHEMERAL") {
    const kp = generateEphemeralKeypair();
    botPubkey = kp.pubkey;
    botPrivkey = kp.privkey;
  } else if (input.signing_type === "NIP_46") {
    const systemKp = await getSystemNip46Keypair(c.env);
    botPubkey = systemKp.pubkey;
    botPrivkey = systemKp.privkey;
  } else if (input.signing_type === "USER_NSEC") {
    if (!input.nsec) {
      return c.json(
        {
          success: false,
          error: "nsec is required when signing_type is USER_NSEC",
        },
        400,
      );
    }
    const encResult = await encryptNsec(input.nsec, c.env.ENCRYPTION_KEY);
    encryptedNsec = JSON.stringify(encResult);
  } else if (input.signing_type === "BOT_ACCOUNT") {
    if (!input.bot_account_id) {
      return c.json(
        {
          success: false,
          error: "bot_account_id is required when signing_type is BOT_ACCOUNT",
        },
        400,
      );
    }
    const botAcc = await c.env.DB.prepare(
      "SELECT bot_pubkey FROM bot_accounts WHERE id = ? AND user_pubkey = ?",
    )
      .bind(input.bot_account_id, userPubkey)
      .first<{ bot_pubkey: string }>();

    if (!botAcc) {
      return c.json(
        { success: false, error: "Selected bot account not found" },
        404,
      );
    }
    botPubkey = botAcc.bot_pubkey;
  }

  const ruleId = crypto.randomUUID();
  const createdAt = new Date().toISOString();
  const targetRelaysJson = JSON.stringify(input.target_relays);
  const activeFlag = input.active ? 1 : 0;

  // Save rule in database
  await c.env.DB.prepare(
    `INSERT INTO rules (id, user_pubkey, name, signing_type, encrypted_nsec, bot_pubkey, bot_privkey, bot_account_id, receiver_npub, template, condition_filter, target_relays, provider, webhook_secret, post_type, nip51_list_id, nip46_bunker_uri, active, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
  )
    .bind(
      ruleId,
      userPubkey,
      input.name,
      input.signing_type,
      encryptedNsec,
      botPubkey,
      botPrivkey,
      input.bot_account_id ?? null,
      input.receiver_npub ?? null,
      input.template,
      input.condition_filter ?? null,
      targetRelaysJson,
      input.provider ?? "custom",
      input.webhook_secret ?? null,
      input.post_type ?? "NOTE",
      input.nip51_list_id ?? null,
      input.nip46_bunker_uri ?? null,
      activeFlag,
      createdAt,
    )
    .run();

  // Update user endpoint count & balance if Pay-Go
  if (user.subscription_tier === "PAY_GO") {
    await c.env.DB.prepare(
      `UPDATE users SET total_endpoints_count = total_endpoints_count + 1, credit_balance = credit_balance - 100, updated_at = ? WHERE pubkey = ?`,
    )
      .bind(createdAt, userPubkey)
      .run();

    const txId = crypto.randomUUID();
    await c.env.DB.prepare(
      `INSERT INTO billing_transactions (id, user_pubkey, type, amount_sats, description, reference_id, metadata, created_at)
       VALUES (?, ?, 'ENDPOINT_CREATION', -100, ?, ?, NULL, ?)`,
    )
      .bind(
        txId,
        userPubkey,
        `Created webhook endpoint "${input.name}"`,
        ruleId,
        createdAt,
      )
      .run();
  } else {
    await c.env.DB.prepare(
      `UPDATE users SET total_endpoints_count = total_endpoints_count + 1, updated_at = ? WHERE pubkey = ?`,
    )
      .bind(createdAt, userPubkey)
      .run();
  }

  const newRule = await c.env.DB.prepare("SELECT * FROM rules WHERE id = ?")
    .bind(ruleId)
    .first<Record<string, unknown>>();

  if (!newRule) {
    return c.json(
      { success: false, error: "Failed to retrieve rule after insertion" },
      500,
    );
  }

  return c.json(
    {
      success: true,
      rule: sanitizeRule(newRule),
    },
    201,
  );
});

// GET /api/v1/rules/:id - Get rule details by ID
rulesRouter.get("/:id", async (c) => {
  const userPubkey = c.get("userPubkey");
  const ruleId = c.req.param("id");

  const rule = await c.env.DB.prepare(
    "SELECT * FROM rules WHERE id = ? AND user_pubkey = ?",
  )
    .bind(ruleId, userPubkey)
    .first<Record<string, unknown>>();

  if (!rule) {
    return c.json({ success: false, error: "Rule not found" }, 404);
  }

  return c.json({
    success: true,
    rule: sanitizeRule(rule),
  });
});

// PUT /api/v1/rules/:id - Update rule
rulesRouter.put("/:id", async (c) => {
  const userPubkey = c.get("userPubkey");
  const ruleId = c.req.param("id");
  const body = await c.req.json();
  const input = UpdateRuleInputSchema.parse(body);

  const existingRule = (await c.env.DB.prepare(
    "SELECT * FROM rules WHERE id = ? AND user_pubkey = ?",
  )
    .bind(ruleId, userPubkey)
    .first<Record<string, unknown>>()) as unknown as Rule | null;

  if (!existingRule) {
    return c.json({ success: false, error: "Rule not found" }, 404);
  }

  let encryptedNsec = existingRule.encrypted_nsec;
  if (input.signing_type === "USER_NSEC" && input.nsec) {
    const encResult = await encryptNsec(input.nsec, c.env.ENCRYPTION_KEY);
    encryptedNsec = JSON.stringify(encResult);
  }

  const name = input.name ?? existingRule.name;
  const signingType = input.signing_type ?? existingRule.signing_type;
  const template = input.template ?? existingRule.template;
  const conditionFilter =
    input.condition_filter !== undefined
      ? input.condition_filter
      : existingRule.condition_filter;
  const targetRelays = input.target_relays
    ? JSON.stringify(input.target_relays)
    : existingRule.target_relays;
  const provider = input.provider ?? existingRule.provider ?? "custom";
  const webhookSecret =
    input.webhook_secret !== undefined
      ? input.webhook_secret
      : existingRule.webhook_secret;
  const postType = input.post_type ?? existingRule.post_type ?? "NOTE";
  const nip51ListId =
    input.nip51_list_id !== undefined
      ? input.nip51_list_id
      : existingRule.nip51_list_id;
  const nip46BunkerUri =
    input.nip46_bunker_uri !== undefined
      ? input.nip46_bunker_uri
      : existingRule.nip46_bunker_uri;
  const botAccountId =
    input.bot_account_id !== undefined
      ? input.bot_account_id
      : existingRule.bot_account_id;
  const receiverNpub =
    input.receiver_npub !== undefined
      ? input.receiver_npub
      : existingRule.receiver_npub;
  const active =
    input.active !== undefined ? (input.active ? 1 : 0) : existingRule.active;

  await c.env.DB.prepare(
    `UPDATE rules SET name = ?, signing_type = ?, encrypted_nsec = ?, template = ?, condition_filter = ?, target_relays = ?, provider = ?, webhook_secret = ?, post_type = ?, nip51_list_id = ?, nip46_bunker_uri = ?, bot_account_id = ?, receiver_npub = ?, active = ?
     WHERE id = ? AND user_pubkey = ?`,
  )
    .bind(
      name,
      signingType,
      encryptedNsec,
      template,
      conditionFilter,
      targetRelays,
      provider,
      webhookSecret,
      postType,
      nip51ListId,
      nip46BunkerUri,
      botAccountId,
      receiverNpub,
      active,
      ruleId,
      userPubkey,
    )
    .run();

  if (c.env.CACHE_KV) {
    try {
      await c.env.CACHE_KV.delete(`rule:${ruleId}`);
    } catch (_err) {
      // KV delete fallback
    }
  }

  const updatedRule = await c.env.DB.prepare(
    "SELECT * FROM rules WHERE id = ? AND user_pubkey = ?",
  )
    .bind(ruleId, userPubkey)
    .first<Record<string, unknown>>();

  return c.json({
    success: true,
    rule: updatedRule ? sanitizeRule(updatedRule) : null,
  });
});

// DELETE /api/v1/rules/:id - Delete rule
rulesRouter.delete("/:id", async (c) => {
  const userPubkey = c.get("userPubkey");
  const ruleId = c.req.param("id");

  const existingRule = await c.env.DB.prepare(
    "SELECT id FROM rules WHERE id = ? AND user_pubkey = ?",
  )
    .bind(ruleId, userPubkey)
    .first();

  if (!existingRule) {
    return c.json({ success: false, error: "Rule not found" }, 404);
  }

  await c.env.DB.prepare("DELETE FROM rules WHERE id = ? AND user_pubkey = ?")
    .bind(ruleId, userPubkey)
    .run();

  // Decrement total_endpoints_count on user record
  const now = new Date().toISOString();
  await c.env.DB.prepare(
    `UPDATE users SET total_endpoints_count = MAX(0, total_endpoints_count - 1), updated_at = ? WHERE pubkey = ?`,
  )
    .bind(now, userPubkey)
    .run();

  return c.json({
    success: true,
    message: "Rule deleted successfully",
  });
});
