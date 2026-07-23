import { Hono } from "hono";
import { z } from "zod";
import type { AppEnv } from "../types";
import { requireAuth } from "../middleware/auth";

export const logsRouter = new Hono<AppEnv>();

// Require NIP-98 auth / JWT authentication for log retrieval
logsRouter.use("*", requireAuth);

const LogsQuerySchema = z.object({
  page: z
    .string()
    .optional()
    .transform((val) => (val ? parseInt(val, 10) : 1)),
  limit: z
    .string()
    .optional()
    .transform((val) => (val ? Math.min(parseInt(val, 10), 100) : 20)),
  rule_id: z.string().optional(),
  status: z.enum(["SUCCESS", "FAILED", "SKIPPED"]).optional(),
});

// GET /api/v1/logs - Retrieve paginated webhook logs for authenticated user
logsRouter.get("/", async (c) => {
  const userPubkey = c.get("userPubkey");

  const parseResult = LogsQuerySchema.safeParse(c.req.query());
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

  const { page, limit, rule_id, status } = parseResult.data;
  const offset = (page - 1) * limit;

  // Build dynamic SQL query
  let baseQuery = `
    FROM webhook_logs l
    JOIN rules r ON l.rule_id = r.id
    WHERE r.user_pubkey = ?
  `;

  const queryParams: unknown[] = [userPubkey];

  if (rule_id) {
    baseQuery += " AND l.rule_id = ?";
    queryParams.push(rule_id);
  }

  if (status) {
    baseQuery += " AND l.status = ?";
    queryParams.push(status);
  }

  // Count total logs matching filter
  const countSql = `SELECT COUNT(*) as count ${baseQuery}`;
  const countRow = await c.env.DB.prepare(countSql)
    .bind(...queryParams)
    .first<{ count: number }>();

  const total = countRow?.count ?? 0;
  const totalPages = Math.ceil(total / limit);

  // Fetch paginated data
  const dataSql = `
    SELECT 
      l.id,
      l.rule_id,
      l.status,
      l.incoming_payload,
      l.generated_event,
      l.delivery_details,
      l.credits_deducted,
      l.created_at,
      r.name as rule_name
    ${baseQuery}
    ORDER BY l.created_at DESC
    LIMIT ? OFFSET ?
  `;

  const { results } = await c.env.DB.prepare(dataSql)
    .bind(...queryParams, limit, offset)
    .all<Record<string, unknown>>();

  // Format JSON fields cleanly for client consumption
  const formattedLogs = results.map((log) => {
    let incomingPayload: unknown = log.incoming_payload;
    let generatedEvent: unknown = log.generated_event;
    let deliveryDetails: unknown = log.delivery_details;

    try {
      if (typeof log.incoming_payload === "string") {
        incomingPayload = JSON.parse(log.incoming_payload);
      }
    } catch (_e) {
      // keep raw string if not JSON
    }

    try {
      if (typeof log.generated_event === "string") {
        generatedEvent = JSON.parse(log.generated_event);
      }
    } catch (_e) {
      // null or string
    }

    try {
      if (typeof log.delivery_details === "string") {
        deliveryDetails = JSON.parse(log.delivery_details);
      }
    } catch (_e) {
      // keep raw string
    }

    return {
      ...log,
      incoming_payload: incomingPayload,
      generated_event: generatedEvent,
      delivery_details: deliveryDetails,
    };
  });

  return c.json({
    success: true,
    logs: formattedLogs,
    pagination: {
      page,
      limit,
      total,
      totalPages,
    },
  });
});
