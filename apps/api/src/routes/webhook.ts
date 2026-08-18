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
  type ExecutionErrorDetail,
} from "@nostrbridge/shared";
import {
  signRuleEvent,
  createNip17DirectMessageEvent,
  broadcastToRelays,
  type UnsignedNostrEvent,
  type RelayPublishResult,
  type SignedNostrEvent,
} from "@nostrbridge/nostr";
import { verifyWebhookSignature } from "../services/webhook-verifier";
import { getSystemNip46Keypair } from "../services/system-keys";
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

  const logFailedExecution = (
    stage: ExecutionErrorDetail["stage"],
    errorMsg: string,
    payload: string,
    details?: Record<string, unknown>,
  ) => {
    if (!c.env?.DB || !rule) return;
    const failLogId = crypto.randomUUID();
    const createdAt = new Date().toISOString();
    const errorDetail: ExecutionErrorDetail = {
      stage,
      error: errorMsg,
      timestamp: createdAt,
      ...(details ? { details } : {}),
    };
    c.executionCtx.waitUntil(
      c.env.DB.prepare(
        `INSERT INTO webhook_logs (id, rule_id, status, incoming_payload, generated_event, delivery_details, credits_deducted, created_at)
         VALUES (?, ?, 'FAILED', ?, NULL, ?, 0, ?)`,
      )
        .bind(
          failLogId,
          rule.id,
          payload,
          JSON.stringify({ error_detail: errorDetail, relay_results: [] }),
          createdAt,
        )
        .run(),
    );
  };

  if (
    (!activePremium && user.subscription_tier === "FREE") ||
    (user.subscription_tier === "PREMIUM" && !activePremium)
  ) {
    if (user.total_shares_count >= 100) {
      const errorMsg =
        "Free tier share limit (100 notes) reached. Upgrade to Premium or Pay-Go.";
      logFailedExecution("QUOTA_CHECK", errorMsg, "");
      return c.json({ success: false, error: errorMsg }, 403);
    }
  } else if (activePremium && user.total_shares_count >= 5000) {
    const errorMsg = "Premium tier share limit (5,000 notes) reached.";
    logFailedExecution("QUOTA_CHECK", errorMsg, "");
    return c.json({ success: false, error: errorMsg }, 403);
  }

  if (user.subscription_tier === "PAY_GO" && user.credit_balance < 10) {
    const errorMsg =
      "Insufficient credit balance. Pay-Go requires at least 10 sats per trigger.";
    logFailedExecution("QUOTA_CHECK", errorMsg, "");
    return c.json({ success: false, error: errorMsg }, 402);
  }

  // 3. Read incoming raw payload text
  let rawPayloadStr = "";
  try {
    rawPayloadStr = await c.req.text();
  } catch (_err) {
    const errorMsg = "Failed to read request body";
    logFailedExecution("BODY_READ", errorMsg, "");
    return c.json({ success: false, error: errorMsg }, 400);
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
      const errorMsg = `Webhook verification failed: ${verifResult.reason || "Invalid secret/signature"}`;
      logFailedExecution("WEBHOOK_VERIFICATION", errorMsg, rawPayloadStr, {
        headers: headersObj,
        queryParams: queryParamsObj,
      });
      return c.json({ success: false, error: errorMsg }, 401);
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
  let matchesCondition = false;
  try {
    matchesCondition = evaluateCondition(rule.condition_filter, parsedPayload);
  } catch (err) {
    const errorMsg = err instanceof Error ? err.message : String(err);
    const errorDetail: ExecutionErrorDetail = {
      stage: "CONDITION_EVALUATION",
      error: `Condition evaluation error: ${errorMsg}`,
      timestamp: createdAt,
    };
    await env.DB.prepare(
      `INSERT INTO webhook_logs (id, rule_id, status, incoming_payload, generated_event, delivery_details, credits_deducted, created_at)
       VALUES (?, ?, 'FAILED', ?, NULL, ?, 0, ?)`,
    )
      .bind(
        logId,
        rule.id,
        rawPayloadStr,
        JSON.stringify({ error_detail: errorDetail, relay_results: [] }),
        createdAt,
      )
      .run();
    return;
  }

  if (!matchesCondition) {
    // Log SKIPPED status
    const skipDetail: ExecutionErrorDetail = {
      stage: "CONDITION_EVALUATION",
      error: "Condition filter evaluated to false",
      timestamp: createdAt,
    };
    await env.DB.prepare(
      `INSERT INTO webhook_logs (id, rule_id, status, incoming_payload, generated_event, delivery_details, credits_deducted, created_at)
       VALUES (?, ?, 'SKIPPED', ?, NULL, ?, 0, ?)`,
    )
      .bind(
        logId,
        rule.id,
        rawPayloadStr,
        JSON.stringify({ error_detail: skipDetail, relay_results: [] }),
        createdAt,
      )
      .run();
    return;
  }

  // 2. Compile content template & determine NIP post type specs
  let compiledContent = "";
  try {
    compiledContent = compileTemplate(rule.template, parsedPayload);
  } catch (err) {
    const errorMsg = err instanceof Error ? err.message : String(err);
    const errorDetail: ExecutionErrorDetail = {
      stage: "TEMPLATE_COMPILATION",
      error: `Template compilation failed: ${errorMsg}`,
      timestamp: createdAt,
    };
    await env.DB.prepare(
      `INSERT INTO webhook_logs (id, rule_id, status, incoming_payload, generated_event, delivery_details, credits_deducted, created_at)
       VALUES (?, ?, 'FAILED', ?, NULL, ?, 0, ?)`,
    )
      .bind(
        logId,
        rule.id,
        rawPayloadStr,
        JSON.stringify({ error_detail: errorDetail, relay_results: [] }),
        createdAt,
      )
      .run();
    return;
  }

  let signedEventJson: string | null = null;
  let signedEvent: SignedNostrEvent;
  try {
    if (rule.signing_type === "BOT_ACCOUNT" && rule.bot_account_id) {
      const botAcc = await env.DB.prepare(
        "SELECT encrypted_bot_privkey, bot_pubkey FROM bot_accounts WHERE id = ?",
      )
        .bind(rule.bot_account_id)
        .first<{ encrypted_bot_privkey: string; bot_pubkey: string }>();

      if (!botAcc) {
        throw new Error(
          `Bot account '${rule.bot_account_id}' referenced by rule was not found`,
        );
      }
      (rule as any).encrypted_bot_privkey = botAcc.encrypted_bot_privkey;
      rule.bot_pubkey = botAcc.bot_pubkey;
    }

    if (rule.signing_type === "NIP_46" && !rule.bot_privkey) {
      const systemKp = await getSystemNip46Keypair(env);
      rule.bot_privkey = systemKp.privkey;
      rule.bot_pubkey = systemKp.pubkey;
    }

    if (rule.post_type === "NIP_17_DM") {
      if (!rule.receiver_npub) {
        throw new Error("Receiver npub is required for NIP-17 DM post type");
      }
      let receiverTarget = rule.receiver_npub;
      try {
        receiverTarget = compileTemplate(rule.receiver_npub, parsedPayload);
      } catch (_err) {
        // Fallback to raw receiver_npub string if template resolution fails
      }
      signedEvent = await createNip17DirectMessageEvent(
        compiledContent,
        receiverTarget,
        rule,
        env.ENCRYPTION_KEY,
      );
    } else {
      const nipSpec = getNipSpecification(
        (rule.post_type as PostType) || "NOTE",
      );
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
      signedEvent = await signRuleEvent(
        unsignedEvent,
        rule,
        env.ENCRYPTION_KEY,
      );
    }

    signedEventJson = JSON.stringify(signedEvent);
  } catch (err) {
    const errorMsg = err instanceof Error ? err.message : String(err);
    const errorDetail: ExecutionErrorDetail = {
      stage: "EVENT_SIGNING",
      error: `Event generation/signing failed (${rule.signing_type}): ${errorMsg}`,
      timestamp: createdAt,
      details: {
        signing_type: rule.signing_type,
        bot_pubkey: rule.bot_pubkey,
        post_type: rule.post_type,
      },
    };
    await env.DB.prepare(
      `INSERT INTO webhook_logs (id, rule_id, status, incoming_payload, generated_event, delivery_details, credits_deducted, created_at)
       VALUES (?, ?, 'FAILED', ?, NULL, ?, 0, ?)`,
    )
      .bind(
        logId,
        rule.id,
        rawPayloadStr,
        JSON.stringify({ error_detail: errorDetail, relay_results: [] }),
        createdAt,
      )
      .run();
    return;
  }

  let deliveryResults: RelayPublishResult[] = [];
  let executionErrorDetail: ExecutionErrorDetail | null = null;

  try {
    // 4. Parse target relays
    const targetRelays: string[] =
      typeof rule.target_relays === "string"
        ? JSON.parse(rule.target_relays)
        : rule.target_relays;

    if (!targetRelays || targetRelays.length === 0) {
      executionErrorDetail = {
        stage: "RELAY_BROADCAST",
        error: "No target relays configured for this rule",
        timestamp: createdAt,
      };
    } else {
      // 5. Broadcast to relays over WebSockets
      deliveryResults = await broadcastToRelays(targetRelays, signedEvent);
      const anySuccess = deliveryResults.some((r) => r.success);
      if (!anySuccess) {
        const failureSummaries = deliveryResults
          .map((r) => `${r.relay}: ${r.message || "Failed to accept event"}`)
          .join("; ");
        executionErrorDetail = {
          stage: "RELAY_BROADCAST",
          error: `All ${deliveryResults.length} relay(s) failed to accept event: ${failureSummaries}`,
          timestamp: createdAt,
        };
      }
    }
  } catch (err) {
    const errorMsg = err instanceof Error ? err.message : String(err);
    executionErrorDetail = {
      stage: "RELAY_BROADCAST",
      error: `Relay broadcast error: ${errorMsg}`,
      timestamp: createdAt,
    };
  }

  const anySuccess = deliveryResults.some((r) => r.success);
  const status = anySuccess ? "SUCCESS" : "FAILED";
  let creditsDeducted = 0;

  if (anySuccess && user.subscription_tier === "PAY_GO") {
    creditsDeducted = 10;
  }

  const deliveryDetailsJson = JSON.stringify({
    error_detail: executionErrorDetail,
    relay_results: deliveryResults,
  });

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
