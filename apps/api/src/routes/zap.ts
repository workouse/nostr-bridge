import { Hono, type Context } from "hono";
import { z } from "zod";
import { jwtVerify } from "jose";
import {
  DEFAULT_LIGHTNING_ADDRESS,
  usdToSats,
  calculateSubscriptionExpiration,
  type User,
} from "@nostrbridge/shared";
import {
  verifyZapReceipt,
  computeSha256Hex,
  verifyNip98Header,
  fetchLnurlInvoice,
  type SignedNostrEvent,
} from "@nostrbridge/nostr";
import type { AppEnv } from "../types";
import { getBtcUsdPrice } from "../services/pricingService";
import { requireAuth } from "../middleware/auth";

export const zapRouter = new Hono<AppEnv>();

const VerifyZapInputSchema = z.object({
  zap_receipt_event: z.object({
    id: z.string(),
    pubkey: z.string(),
    created_at: z.number(),
    kind: z.number(),
    tags: z.array(z.array(z.string())),
    content: z.string(),
    sig: z.string(),
  }),
  payment_hash: z.string().optional(),
  tier: z.enum(["PREMIUM", "PAY_GO"]).optional(),
});

// Helper to generate edge-compatible Bolt11 payment hash & mock invoice string
function createBolt11Invoice(
  amountSats: number,
  userPubkey: string,
): {
  paymentHash: string;
  invoice: string;
} {
  const timestamp = Date.now();
  const rawInput = `${userPubkey}:${amountSats}:${timestamp}:${Math.random()}`;
  const paymentHash = computeSha256Hex(rawInput);
  const invoice = `lnbc${amountSats}u1p${paymentHash.substring(0, 30)}...`;
  return { paymentHash, invoice };
}

// Helper to extract pubkey from Authorization header (JWT or NIP-98)
async function extractPubkeyFromAuthHeader(
  c: Context<AppEnv>,
): Promise<string | null> {
  const authHeader = c.req.header("Authorization");
  if (!authHeader) return null;

  try {
    if (authHeader.startsWith("Nostr ")) {
      const verification = await verifyNip98Header(
        authHeader,
        c.req.url,
        c.req.method,
      );
      if (verification.isValid && verification.pubkey) {
        return verification.pubkey;
      }
    } else if (authHeader.startsWith("Bearer ")) {
      const token = authHeader.substring(7).trim();
      const secret = new TextEncoder().encode(c.env?.JWT_SECRET);
      const { payload } = await jwtVerify(token, secret);
      const pubkey = (payload.sub || payload.pubkey) as string | undefined;
      if (pubkey && pubkey.length === 64) {
        return pubkey;
      }
    }
  } catch (_err) {
    // Return null if authorization header fails verification
  }
  return null;
}

// GET /.well-known/lnurlp/:pubkey - LNURL-pay metadata specification
zapRouter.get("/.well-known/lnurlp/:pubkey", async (c) => {
  const pubkey = c.req.param("pubkey");
  if (!pubkey) {
    return c.json({ status: "ERROR", reason: "Missing pubkey parameter" }, 400);
  }

  // Validate that this pubkey actually exists in our system before building callback
  if (c.env?.DB) {
    const userExists = await c.env.DB.prepare(
      "SELECT pubkey FROM users WHERE pubkey = ?",
    )
      .bind(pubkey)
      .first<{ pubkey: string }>();

    if (!userExists) {
      return c.json(
        { status: "ERROR", reason: "Unknown recipient pubkey" },
        404,
      );
    }
  }

  const url = new URL(c.req.url);
  const host = url.host;
  const protocol = url.protocol;
  const callbackUrl = `${protocol}//${host}/api/v1/zap/callback?pubkey=${pubkey}`;

  const metadata = [
    [
      "text/plain",
      `Pay NostrBridge subscription or balance for ${pubkey} (${DEFAULT_LIGHTNING_ADDRESS})`,
    ],
    ["text/identifier", DEFAULT_LIGHTNING_ADDRESS],
  ];

  return c.json({
    callback: callbackUrl,
    maxSendable: 100000000000, // 100,000,000 sats in millisats
    minSendable: 10000, // 10 sats in millisats
    metadata: JSON.stringify(metadata),
    tag: "payRequest",
    allowsNostr: true,
    nostrPubkey: pubkey,
  });
});

// GET /api/v1/zap/callback & /v1/zap/callback - LNURL-pay callback invoice generator
async function handleZapCallback(c: Context<AppEnv>): Promise<Response> {
  const requestedPubkey = c.req.query("pubkey");
  const amountStr = c.req.query("amount");
  const tier = c.req.query("tier") as "PREMIUM" | "PAY_GO" | undefined;

  // Resolve the authenticated identity from the Authorization header
  const authPubkey = await extractPubkeyFromAuthHeader(c);

  // If a pubkey query param is provided, it must match the authenticated caller
  // to prevent creating invoices on behalf of arbitrary accounts.
  if (requestedPubkey && authPubkey && requestedPubkey !== authPubkey) {
    return c.json(
      {
        status: "ERROR",
        reason: "Pubkey parameter does not match authenticated identity",
      },
      403,
    );
  }

  const userPubkey = authPubkey || requestedPubkey;

  if (!userPubkey) {
    return c.json(
      {
        status: "ERROR",
        reason: "Missing pubkey query parameter or valid Authorization header",
      },
      400,
    );
  }

  let amountSats = 0;
  if (tier === "PREMIUM") {
    const btcUsdRate = await getBtcUsdPrice(c.env);
    amountSats = usdToSats(10, btcUsdRate);
  } else if (amountStr) {
    const millisats = parseInt(amountStr, 10);
    if (isNaN(millisats) || millisats <= 0) {
      return c.json(
        { status: "ERROR", reason: "Invalid amount parameter" },
        400,
      );
    }
    amountSats = Math.floor(millisats / 1000);
  } else {
    return c.json(
      { status: "ERROR", reason: "Must specify amount or tier=PREMIUM" },
      400,
    );
  }

  if (amountSats <= 0) {
    amountSats = 1000; // Default minimum fallback sats
  }

  let paymentHash: string;
  let invoice: string;
  let verifyUrl: string | undefined;

  try {
    const comment = `NostrBridge top-up for ${userPubkey.substring(0, 8)}...`;
    const res = await fetchLnurlInvoice(
      DEFAULT_LIGHTNING_ADDRESS,
      amountSats,
      comment,
    );
    paymentHash = res.paymentHash;
    invoice = res.pr;
    verifyUrl = res.verify;
  } catch (_err) {
    const fallback = createBolt11Invoice(amountSats, userPubkey);
    paymentHash = fallback.paymentHash;
    invoice = fallback.invoice;
  }

  const now = new Date().toISOString();
  const txId = crypto.randomUUID();
  const txType = tier === "PREMIUM" ? "PREMIUM_PURCHASE" : "TOPUP";
  const desc =
    tier === "PREMIUM"
      ? "Premium Subscription Upgrade (30 Days)"
      : `Lightning Top-Up of ${amountSats} sats`;

  // Register pending invoice in D1 billing_transactions
  if (c.env?.DB) {
    await c.env.DB.prepare(
      `INSERT INTO billing_transactions (id, user_pubkey, type, status, amount_sats, description, payment_hash, verify_url, created_at, updated_at)
       VALUES (?, ?, ?, 'PENDING', ?, ?, ?, ?, ?, ?)`,
    )
      .bind(
        txId,
        userPubkey,
        txType,
        amountSats,
        desc,
        paymentHash,
        verifyUrl || null,
        now,
        now,
      )
      .run();
  }

  return c.json({
    pr: invoice,
    payment_hash: paymentHash,
    verify_url: verifyUrl,
    routes: [],
  });
}

zapRouter.get("/api/v1/zap/callback", requireAuth, handleZapCallback);
zapRouter.get("/v1/zap/callback", requireAuth, handleZapCallback);

// GET /api/v1/zap/status & /v1/zap/status - Query invoice status and poll LNURL verify endpoint
// Requires authentication: users can only query status for their own invoices.
async function handleZapStatus(c: Context<AppEnv>): Promise<Response> {
  const authenticatedPubkey = c.get("userPubkey");
  const paymentHash = c.req.query("payment_hash");
  if (!paymentHash) {
    return c.json(
      { status: "ERROR", reason: "Missing payment_hash query parameter" },
      400,
    );
  }

  if (!c.env?.DB) {
    return c.json({ status: "UNKNOWN", settled: false });
  }

  // Scope lookup to the authenticated user's invoices to prevent cross-user data leakage
  const invoice = await c.env.DB.prepare(
    "SELECT * FROM billing_transactions WHERE payment_hash = ? AND user_pubkey = ?",
  )
    .bind(paymentHash, authenticatedPubkey)
    .first<{
      id: string;
      user_pubkey: string;
      amount_sats: number;
      status: string;
      verify_url?: string;
    }>();

  if (!invoice) {
    return c.json({ status: "ERROR", reason: "Invoice not found" }, 404);
  }

  if (invoice.status === "PAID") {
    return c.json({
      status: "PAID",
      settled: true,
      amount_sats: invoice.amount_sats,
    });
  }

  // Poll LNURL verify URL if present
  if (invoice.verify_url) {
    try {
      const res = await fetch(invoice.verify_url, {
        headers: { Accept: "application/json" },
      });
      if (res.ok) {
        const data = (await res.json()) as {
          settled?: boolean;
          status?: string;
          preimage?: string;
        };
        if (data.settled === true || (data.status === "OK" && data.preimage)) {
          const nowIso = new Date().toISOString();

          await c.env.DB.prepare(
            "UPDATE billing_transactions SET status = 'PAID', updated_at = ? WHERE payment_hash = ? AND user_pubkey = ?",
          )
            .bind(nowIso, paymentHash, authenticatedPubkey)
            .run();

          await c.env.DB.prepare(
            `UPDATE users 
             SET credit_balance = credit_balance + ?, 
                 subscription_tier = CASE WHEN subscription_tier = 'FREE' THEN 'PAY_GO' ELSE subscription_tier END,
                 updated_at = ? 
             WHERE pubkey = ?`,
          )
            .bind(invoice.amount_sats, nowIso, invoice.user_pubkey)
            .run();

          return c.json({
            status: "PAID",
            settled: true,
            amount_sats: invoice.amount_sats,
          });
        }
      }
    } catch (_err) {
      // Ignore network fetch errors during status polling
    }
  }

  return c.json({
    status: invoice.status,
    settled: invoice.status === "PAID",
    amount_sats: invoice.amount_sats,
  });
}

zapRouter.get("/api/v1/zap/status", requireAuth, handleZapStatus);
zapRouter.get("/v1/zap/status", requireAuth, handleZapStatus);

// POST /api/v1/zap/verify & /v1/zap/verify - Verify Kind 9735 Zap Receipt event and credit user account
// Requires authentication: only the recipient of a zap can verify and claim its credits.
async function handleZapVerify(c: Context<AppEnv>): Promise<Response> {
  const authenticatedPubkey = c.get("userPubkey");
  const body = await c.req.json();
  const input = VerifyZapInputSchema.parse(body);

  const zapEvent = input.zap_receipt_event as SignedNostrEvent;

  // 1. Verify cryptographic signature & structure of Zap Receipt event
  const verifyResult = verifyZapReceipt(zapEvent);
  if (!verifyResult.valid) {
    return c.json(
      { success: false, error: verifyResult.error || "Invalid Zap Receipt" },
      400,
    );
  }

  const recipientPubkey = verifyResult.recipientPubkey!;

  // 2. Enforce that the authenticated caller IS the zap recipient.
  //    This prevents replay attacks where someone else's zap receipt is submitted
  //    to credit a different (or the attacker's) account.
  if (recipientPubkey !== authenticatedPubkey) {
    return c.json(
      {
        success: false,
        error:
          "Forbidden: zap receipt recipient does not match authenticated identity",
      },
      403,
    );
  }

  // 3. Fetch or create user record in D1
  let user = c.env?.DB
    ? await c.env.DB.prepare("SELECT * FROM users WHERE pubkey = ?")
        .bind(recipientPubkey)
        .first<User>()
    : null;

  const now = new Date();
  const nowIso = now.toISOString();

  if (!user && c.env?.DB) {
    await c.env.DB.prepare(
      `INSERT INTO users (pubkey, credit_balance, subscription_tier, total_shares_count, total_endpoints_count, created_at, updated_at)
       VALUES (?, 0, 'FREE', 0, 0, ?, ?)`,
    )
      .bind(recipientPubkey, nowIso, nowIso)
      .run();

    user = await c.env.DB.prepare("SELECT * FROM users WHERE pubkey = ?")
      .bind(recipientPubkey)
      .first<User>();
  }

  // 3. Check matching pending invoice or calculate payment amount
  let invoiceAmountSats = 1000; // Fallback
  const paymentHash = input.payment_hash;

  if (c.env?.DB && paymentHash) {
    const existingInvoice = await c.env.DB.prepare(
      "SELECT * FROM billing_transactions WHERE payment_hash = ?",
    )
      .bind(paymentHash)
      .first<{ id: string; amount_sats: number; status: string }>();

    if (existingInvoice) {
      if (existingInvoice.status === "PAID") {
        return c.json({
          success: true,
          message: "Invoice already settled previously",
          user,
        });
      }

      invoiceAmountSats = existingInvoice.amount_sats;
      await c.env.DB.prepare(
        "UPDATE billing_transactions SET status = 'PAID', updated_at = ? WHERE payment_hash = ?",
      )
        .bind(nowIso, paymentHash)
        .run();
    }
  }

  // 4. Update user account tier or credit balance
  const isPremiumUpgrade = input.tier === "PREMIUM";

  if (isPremiumUpgrade) {
    const newExpirationIso = calculateSubscriptionExpiration(
      user?.subscription_expires_at,
      now,
    );

    if (c.env?.DB) {
      await c.env.DB.prepare(
        `UPDATE users 
         SET subscription_tier = 'PREMIUM', 
             subscription_paid_at = ?, 
             subscription_expires_at = ?, 
             updated_at = ? 
         WHERE pubkey = ?`,
      )
        .bind(nowIso, newExpirationIso, nowIso, recipientPubkey)
        .run();
    }
  } else {
    // Pay-Go or prepaid credit top-up
    const currentTier = user?.subscription_tier || "FREE";
    const newTier = currentTier === "FREE" ? "PAY_GO" : currentTier;

    if (c.env?.DB) {
      await c.env.DB.prepare(
        `UPDATE users 
         SET credit_balance = credit_balance + ?, 
             subscription_tier = ?, 
             updated_at = ? 
         WHERE pubkey = ?`,
      )
        .bind(invoiceAmountSats, newTier, nowIso, recipientPubkey)
        .run();
    }
  }

  if (c.env?.DB && !paymentHash) {
    const txId = crypto.randomUUID();
    const txType = isPremiumUpgrade ? "PREMIUM_PURCHASE" : "TOPUP";
    const desc = isPremiumUpgrade
      ? "Premium Subscription Upgrade (30 Days)"
      : `Lightning Top-Up of ${invoiceAmountSats} sats`;

    await c.env.DB.prepare(
      `INSERT INTO billing_transactions (id, user_pubkey, type, status, amount_sats, description, payment_hash, created_at, updated_at)
       VALUES (?, ?, ?, 'PAID', ?, ?, NULL, ?, ?)`,
    )
      .bind(
        txId,
        recipientPubkey,
        txType,
        invoiceAmountSats,
        desc,
        nowIso,
        nowIso,
      )
      .run();
  }

  const updatedUser = c.env?.DB
    ? await c.env.DB.prepare("SELECT * FROM users WHERE pubkey = ?")
        .bind(recipientPubkey)
        .first<User>()
    : {
        pubkey: recipientPubkey,
        credit_balance: isPremiumUpgrade ? 0 : invoiceAmountSats,
        subscription_tier: isPremiumUpgrade ? "PREMIUM" : "PAY_GO",
        total_shares_count: 0,
        total_endpoints_count: 0,
        subscription_paid_at: nowIso,
        subscription_expires_at: isPremiumUpgrade
          ? calculateSubscriptionExpiration(null, now)
          : null,
        created_at: nowIso,
        updated_at: nowIso,
      };

  return c.json({
    success: true,
    message: isPremiumUpgrade
      ? "Premium subscription activated/extended for 30 days"
      : `Account credited with ${invoiceAmountSats} sats`,
    user: updatedUser,
  });
}

zapRouter.post("/api/v1/zap/verify", requireAuth, handleZapVerify);
zapRouter.post("/v1/zap/verify", requireAuth, handleZapVerify);
