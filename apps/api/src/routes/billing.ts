import { Hono } from "hono";
import { z } from "zod";
import type { AppEnv } from "../types";
import { requireAuth } from "../middleware/auth";
import type { BillingTransaction } from "@nostrbridge/shared";

export const billingRouter = new Hono<AppEnv>();

billingRouter.use("*", requireAuth);

const BillingHistoryQuerySchema = z.object({
  page: z
    .string()
    .optional()
    .transform((val) => (val ? parseInt(val, 10) : 1)),
  limit: z
    .string()
    .optional()
    .transform((val) => (val ? Math.min(parseInt(val, 10), 100) : 20)),
  type: z
    .enum([
      "TOPUP",
      "PREMIUM_PURCHASE",
      "ENDPOINT_CREATION",
      "WEBHOOK_SHARE",
      "PROMO_CLAIM",
    ])
    .optional(),
  status: z.enum(["PENDING", "PAID", "FAILED"]).optional().default("PAID"),
});

interface RawTransactionRow {
  id: string;
  user_pubkey: string;
  type: string;
  status: string;
  amount_sats: number;
  description: string;
  payment_hash: string | null;
  verify_url: string | null;
  reference_id: string | null;
  metadata: string | null;
  created_at: string;
  updated_at: string;
}

// POST /api/v1/billing/claim-promo - Redeem promo code for bonus credits
billingRouter.post("/claim-promo", async (c) => {
  const userPubkey = c.get("userPubkey");

  let codeInput: string;
  try {
    const body = await c.req.json<{ code?: string }>();
    if (!body?.code || typeof body.code !== "string") {
      return c.json({ success: false, error: "Promo code is required" }, 400);
    }
    codeInput = body.code.trim().toUpperCase();
  } catch (_e) {
    return c.json({ success: false, error: "Invalid JSON payload" }, 400);
  }

  if (!c.env?.DB) {
    return c.json({ success: false, error: "Database unavailable" }, 500);
  }

  // 1. Fetch promo code definition
  const promo = await c.env.DB.prepare(
    "SELECT * FROM promo_codes WHERE code = ? AND active = 1",
  )
    .bind(codeInput)
    .first<{
      code: string;
      credit_amount: number;
      max_claims: number;
      active: number;
    }>();

  if (!promo) {
    return c.json(
      { success: false, error: "Invalid or inactive promo code" },
      404,
    );
  }

  // 2. Check if user already claimed this promo code
  const existingClaim = await c.env.DB.prepare(
    "SELECT id FROM user_promo_claims WHERE user_pubkey = ? AND promo_code = ?",
  )
    .bind(userPubkey, promo.code)
    .first<{ id: string }>();

  if (existingClaim) {
    return c.json(
      { success: false, error: "You have already claimed this promo code." },
      400,
    );
  }

  // 3. Check total claims limit if max_claims > 0
  if (promo.max_claims > 0) {
    const countRow = await c.env.DB.prepare(
      "SELECT COUNT(*) as count FROM user_promo_claims WHERE promo_code = ?",
    )
      .bind(promo.code)
      .first<{ count: number }>();

    if (countRow && countRow.count >= promo.max_claims) {
      return c.json(
        {
          success: false,
          error: "This promo code has reached its maximum claim limit",
        },
        400,
      );
    }
  }

  // 4. Record claim and update credit balance atomically
  const claimId = crypto.randomUUID();
  const txId = crypto.randomUUID();
  const now = new Date().toISOString();

  try {
    await c.env.DB.batch([
      c.env.DB.prepare(
        `INSERT INTO user_promo_claims (id, user_pubkey, promo_code, credits_awarded, claimed_at)
         VALUES (?, ?, ?, ?, ?)`,
      ).bind(claimId, userPubkey, promo.code, promo.credit_amount, now),
      c.env.DB.prepare(
        `UPDATE users
         SET credit_balance = credit_balance + ?, updated_at = ?
         WHERE pubkey = ?`,
      ).bind(promo.credit_amount, now, userPubkey),
      c.env.DB.prepare(
        `INSERT INTO billing_transactions (id, user_pubkey, type, status, amount_sats, description, reference_id, created_at, updated_at)
         VALUES (?, ?, 'PROMO_CLAIM', 'PAID', ?, ?, ?, ?, ?)`,
      ).bind(
        txId,
        userPubkey,
        promo.credit_amount,
        `Promo Code Claim (${promo.code})`,
        promo.code,
        now,
        now,
      ),
    ]);
  } catch (err: unknown) {
    const errMsg = err instanceof Error ? err.message : String(err);
    if (errMsg.includes("UNIQUE constraint failed")) {
      return c.json(
        { success: false, error: "You have already claimed this promo code." },
        400,
      );
    }
    return c.json(
      { success: false, error: `Failed to claim promo code: ${errMsg}` },
      500,
    );
  }

  // 5. Fetch updated balance
  const updatedUser = await c.env.DB.prepare(
    "SELECT credit_balance FROM users WHERE pubkey = ?",
  )
    .bind(userPubkey)
    .first<{ credit_balance: number }>();

  return c.json({
    success: true,
    message: `Successfully claimed ${promo.credit_amount.toLocaleString()} free credits!`,
    creditsAdded: promo.credit_amount,
    newBalance: updatedUser?.credit_balance ?? 0,
  });
});

// GET /api/v1/billing/history - Get user spend & payment transaction history directly from billing_transactions
billingRouter.get("/history", async (c) => {
  const userPubkey = c.get("userPubkey");

  const parseResult = BillingHistoryQuerySchema.safeParse(c.req.query());
  if (!parseResult.success) {
    return c.json(
      {
        success: false,
        error: "Invalid query parameters",
        details: parseResult.error.flatten(),
      },
      400,
    );
  }

  const { page, limit, type, status } = parseResult.data;
  const offset = (page - 1) * limit;

  if (!c.env?.DB) {
    return c.json({
      success: true,
      transactions: [],
      summary: { total_paid_sats: 0, total_spent_sats: 0 },
      pagination: { page, limit, total: 0, totalPages: 0 },
    });
  }

  let baseQuery = `FROM billing_transactions WHERE user_pubkey = ?`;
  const queryParams: unknown[] = [userPubkey];

  if (status) {
    baseQuery += " AND status = ?";
    queryParams.push(status);
  }

  if (type) {
    baseQuery += " AND type = ?";
    queryParams.push(type);
  }

  // Count total matching transactions
  const countSql = `SELECT COUNT(*) as count ${baseQuery}`;
  const countRow = await c.env.DB.prepare(countSql)
    .bind(...queryParams)
    .first<{ count: number }>();

  const total = countRow?.count ?? 0;
  const totalPages = Math.ceil(total / limit);

  // Fetch paginated transactions
  const dataSql = `SELECT * ${baseQuery} ORDER BY created_at DESC LIMIT ? OFFSET ?`;
  const dataParams = [...queryParams, limit, offset];

  const { results } = await c.env.DB.prepare(dataSql)
    .bind(...dataParams)
    .all<RawTransactionRow>();

  // Fetch summary totals (Total Paid vs Total Spent)
  const summarySql = `
    SELECT 
      SUM(CASE WHEN amount_sats > 0 THEN amount_sats ELSE 0 END) as total_paid_sats,
      SUM(CASE WHEN amount_sats < 0 THEN ABS(amount_sats) ELSE 0 END) as total_spent_sats
    ${baseQuery}
  `;
  const summaryRow = await c.env.DB.prepare(summarySql)
    .bind(...queryParams)
    .first<{
      total_paid_sats: number | null;
      total_spent_sats: number | null;
    }>();

  const formattedTransactions: BillingTransaction[] = results.map((row) => {
    let parsedMetadata: Record<string, unknown> | null = null;
    if (row.metadata) {
      try {
        parsedMetadata = JSON.parse(row.metadata);
      } catch (_e) {
        parsedMetadata = null;
      }
    }

    return {
      id: row.id,
      user_pubkey: row.user_pubkey,
      type: row.type as BillingTransaction["type"],
      status: row.status as BillingTransaction["status"],
      amount_sats: row.amount_sats,
      description: row.description,
      payment_hash: row.payment_hash,
      verify_url: row.verify_url,
      reference_id: row.reference_id,
      metadata: parsedMetadata,
      created_at: row.created_at,
      updated_at: row.updated_at,
    };
  });

  return c.json({
    success: true,
    transactions: formattedTransactions,
    summary: {
      total_paid_sats: summaryRow?.total_paid_sats ?? 0,
      total_spent_sats: summaryRow?.total_spent_sats ?? 0,
    },
    pagination: {
      page,
      limit,
      total,
      totalPages,
    },
  });
});
