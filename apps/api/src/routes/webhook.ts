import { Hono } from "hono";
import {
  evaluateCondition,
  compileTemplate,
  isSubscriptionActive,
  getProviderById,
  getNipSpecification,
  type Rule,
  type User,
  type PostType,
} from "@nostrbridge/shared";
import {
  signRuleEvent,
  broadcastToRelays,
  type UnsignedNostrEvent,
} from "@nostrbridge/nostr";
import { verifyWebhookSignature } from "../services/webhook-verifier";
import type { AppEnv, Env } from "../types";

export const webhookRouter = new Hono<AppEnv>();

// Helper to fetch rule with KV caching
async function getRuleById(env: Env, ruleId: string): Promise<Rule | null> {
  const cacheKey = `rule:${ruleId}`;

  if (env?.CACHE_KV) {
    try {
      const cached = await env.CACHE_KV.get(cacheKey);
      if (cached) {
        return JSON.parse(cached) as Rule;
      }
    } catch (_err) {
      // KV read fallback
    }
  }

  if (!env?.DB) {
    return null;
  }

  const rule = await env.DB.prepare("SELECT * FROM rules WHERE id = ?")
    .bind(ruleId)
    .first<Rule>();

  if (rule && env?.CACHE_KV) {
    try {
      await env.CACHE_KV.put(cacheKey, JSON.stringify(rule), {
        expirationTtl: 300, // 5 minutes TTL
      });
    } catch (_err) {
      // KV write fallback
    }
  }

  return rule;
}

// POST /v1/wh/:rule_id - Public Intake Webhook Endpoint
webhookRouter.post("/:rule_id", async (c) => {
  const ruleId = c.req.param("rule_id");

  if (!ruleId) {
    return c.json({ success: false, error: "Missing rule_id parameter" }, 400);
  }

  // 1. Fetch rule configuration
  const rule = await getRuleById(c.env, ruleId);
  if (!rule || !rule.active) {
    return c.json(
      { success: false, error: "Active webhook rule not found" },
      404,
    );
  }

  // 2. Validate user subscription status and credit balance
  const user = c.env?.DB
    ? await c.env.DB.prepare("SELECT * FROM users WHERE pubkey = ?")
        .bind(rule.user_pubkey)
        .first<User>()
    : null;

  if (!user) {
    return c.json(
      { success: false, error: "Rule owner user account not found" },
      404,
    );
  }

  const activePremium = isSubscriptionActive(user);

  if (
    (!activePremium && user.subscription_tier === "FREE") ||
    (user.subscription_tier === "PREMIUM" && !activePremium)
  ) {
    if (user.total_shares_count >= 100) {
      return c.json(
        {
          success: false,
          error:
            "Free tier share limit (100 notes) reached. Upgrade to Premium or Pay-Go.",
        },
        403,
      );
    }
  } else if (activePremium && user.total_shares_count >= 5000) {
    return c.json(
      {
        success: false,
        error: "Premium tier share limit (5,000 notes) reached.",
      },
      403,
    );
  }

  if (user.subscription_tier === "PAY_GO" && user.credit_balance < 10) {
    return c.json(
      {
        success: false,
        error:
          "Insufficient credit balance. Pay-Go requires at least 10 sats per trigger.",
      },
      402,
    );
  }

  // 3. Read incoming raw payload text
  let rawPayloadStr = "";
  try {
    rawPayloadStr = await c.req.text();
  } catch (_err) {
    return c.json(
      { success: false, error: "Failed to read request body" },
      400,
    );
  }

  // 4. Verify Webhook Secret & Signature if configured
  if (rule.webhook_secret) {
    const providerObj = getProviderById(rule.provider || "custom");
    const headersObj: Record<string, string | undefined> = {};
    c.req.raw.headers.forEach((value, key) => {
      headersObj[key] = value;
    });

    const queryParamsObj = c.req.query();

    const verifResult = await verifyWebhookSignature({
      provider: providerObj,
      secret: rule.webhook_secret,
      rawBody: rawPayloadStr,
      headers: headersObj,
      queryParams: queryParamsObj,
    });

    if (!verifResult.valid) {
      return c.json(
        {
          success: false,
          error: `Webhook verification failed: ${verifResult.reason || "Invalid secret/signature"}`,
        },
        401,
      );
    }
  }

  const logId = crypto.randomUUID();

  // 4. Delegate heavy processing (condition evaluation, signing, relay broadcast) to non-blocking background context
  c.executionCtx.waitUntil(
    processWebhookExecution(c.env, rule, user, logId, rawPayloadStr),
  );

  // 5. Return immediate HTTP 202 Accepted response
  return c.json(
    {
      success: true,
      message: "Webhook payload queued for execution",
      log_id: logId,
    },
    202,
  );
});

async function processWebhookExecution(
  env: Env,
  rule: Rule,
  user: User,
  logId: string,
  rawPayloadStr: string,
): Promise<void> {
  const createdAt = new Date().toISOString();
  let parsedPayload: unknown = null;

  try {
    parsedPayload = JSON.parse(rawPayloadStr);
  } catch (_err) {
    // If not valid JSON, treat as text wrapper
    parsedPayload = { raw_body: rawPayloadStr };
  }

  // 1. Evaluate condition filter
  const matchesCondition = evaluateCondition(
    rule.condition_filter,
    parsedPayload,
  );

  if (!matchesCondition) {
    // Log SKIPPED status
    await env.DB.prepare(
      `INSERT INTO webhook_logs (id, rule_id, status, incoming_payload, generated_event, delivery_details, credits_deducted, created_at)
       VALUES (?, ?, 'SKIPPED', ?, NULL, ?, 0, ?)`,
    )
      .bind(
        logId,
        rule.id,
        rawPayloadStr,
        JSON.stringify([{ message: "Condition filter evaluated to false" }]),
        createdAt,
      )
      .run();
    return;
  }

  // 2. Compile content template & determine NIP post type specs
  const compiledContent = compileTemplate(rule.template, parsedPayload);
  const nipSpec = getNipSpecification((rule.post_type as PostType) || "NOTE");

  const tags = [...nipSpec.defaultTags];
  if (rule.nip51_list_id) {
    tags.push(["l", rule.nip51_list_id]);
  }

  const unsignedEvent: UnsignedNostrEvent = {
    kind: nipSpec.kind,
    created_at: Math.floor(Date.now() / 1000),
    tags,
    content: compiledContent,
  };

  let creditsDeducted = 0;
  let signedEventJson: string | null = null;
  let deliveryDetailsJson = "[]";
  let status = "FAILED";

  try {
    // 3. Sign event
    const signedEvent = await signRuleEvent(
      unsignedEvent,
      rule,
      env.ENCRYPTION_KEY,
    );
    signedEventJson = JSON.stringify(signedEvent);

    // 4. Parse target relays
    const targetRelays: string[] =
      typeof rule.target_relays === "string"
        ? JSON.parse(rule.target_relays)
        : rule.target_relays;

    // 5. Broadcast to relays over WebSockets
    const deliveryResults = await broadcastToRelays(targetRelays, signedEvent);
    deliveryDetailsJson = JSON.stringify(deliveryResults);

    const anySuccess = deliveryResults.some((r) => r.success);
    status = anySuccess ? "SUCCESS" : "FAILED";

    if (user.subscription_tier === "PAY_GO") {
      creditsDeducted = 10;
    }
  } catch (err) {
    const errorMsg = err instanceof Error ? err.message : String(err);
    deliveryDetailsJson = JSON.stringify([{ error: errorMsg }]);
    status = "FAILED";
  }

  // 6. Update user shares & credit balance in D1
  if (creditsDeducted > 0) {
    await env.DB.prepare(
      `UPDATE users SET total_shares_count = total_shares_count + 1, credit_balance = credit_balance - ?, updated_at = ? WHERE pubkey = ?`,
    )
      .bind(creditsDeducted, createdAt, user.pubkey)
      .run();

    const txId = crypto.randomUUID();
    await env.DB.prepare(
      `INSERT INTO billing_transactions (id, user_pubkey, type, amount_sats, description, reference_id, metadata, created_at)
       VALUES (?, ?, 'WEBHOOK_SHARE', ?, ?, ?, NULL, ?)`,
    )
      .bind(
        txId,
        user.pubkey,
        -creditsDeducted,
        `Webhook note share for rule "${rule.name}"`,
        logId,
        createdAt,
      )
      .run();
  } else {
    await env.DB.prepare(
      `UPDATE users SET total_shares_count = total_shares_count + 1, updated_at = ? WHERE pubkey = ?`,
    )
      .bind(createdAt, user.pubkey)
      .run();
  }

  // 7. Write execution record into `webhook_logs`
  await env.DB.prepare(
    `INSERT INTO webhook_logs (id, rule_id, status, incoming_payload, generated_event, delivery_details, credits_deducted, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
  )
    .bind(
      logId,
      rule.id,
      status,
      rawPayloadStr,
      signedEventJson,
      deliveryDetailsJson,
      creditsDeducted,
      createdAt,
    )
    .run();
}
