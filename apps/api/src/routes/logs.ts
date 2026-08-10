import { Hono } from "hono";
import { z } from "zod";
import type { AppEnv } from "../types";
import { requireAuth } from "../middleware/auth";
import {
  broadcastToRelays,
  type RelayPublishResult,
  type SignedNostrEvent,
} from "@nostrbridge/nostr";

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

const LogRetrySchema = z.object({
  scope: z.enum(["failed", "all"]).optional().default("failed"),
  relays: z.array(z.string()).optional(),
});

// POST /api/v1/logs/:id/retry - Reshare / retry broadcasting event for a specific log
logsRouter.post("/:id/retry", async (c) => {
  const userPubkey = c.get("userPubkey");
  const logId = c.req.param("id");

  let body: { scope?: "failed" | "all"; relays?: string[] } = {};
  try {
    const rawBody = await c.req.json();
    const parseResult = LogRetrySchema.safeParse(rawBody);
    if (parseResult.success) {
      body = parseResult.data;
    }
  } catch (_e) {
    // Body is optional
  }

  // Fetch log ensuring it belongs to user
  const logSql = `
    SELECT 
      l.id,
      l.rule_id,
      l.status,
      l.generated_event,
      l.delivery_details,
      r.target_relays
    FROM webhook_logs l
    JOIN rules r ON l.rule_id = r.id
    WHERE l.id = ? AND r.user_pubkey = ?
  `;

  const logRecord = await c.env.DB.prepare(logSql)
    .bind(logId, userPubkey)
    .first<{
      id: string;
      rule_id: string;
      status: string;
      generated_event: string | null;
      delivery_details: string | null;
      target_relays: string;
    }>();

  if (!logRecord) {
    return c.json(
      {
        success: false,
        error: "Execution log not found or access denied",
      },
      404,
    );
  }

  if (!logRecord.generated_event) {
    return c.json(
      {
        success: false,
        error: "No signed Nostr event exists for this log to reshare",
      },
      400,
    );
  }

  let signedEvent: SignedNostrEvent;
  try {
    signedEvent =
      typeof logRecord.generated_event === "string"
        ? JSON.parse(logRecord.generated_event)
        : (logRecord.generated_event as unknown as SignedNostrEvent);
  } catch (_e) {
    return c.json(
      {
        success: false,
        error: "Invalid signed Nostr event data in log",
      },
      400,
    );
  }

  let existingDetails: RelayPublishResult[] = [];
  let existingErrorDetail: unknown = null;
  try {
    if (logRecord.delivery_details) {
      const parsed =
        typeof logRecord.delivery_details === "string"
          ? JSON.parse(logRecord.delivery_details)
          : logRecord.delivery_details;

      if (Array.isArray(parsed)) {
        existingDetails = parsed;
      } else if (parsed && typeof parsed === "object") {
        if (
          "relay_results" in parsed &&
          Array.isArray((parsed as { relay_results: unknown }).relay_results)
        ) {
          existingDetails = (parsed as { relay_results: RelayPublishResult[] })
            .relay_results;
        }
        if ("error_detail" in parsed) {
          existingErrorDetail = (parsed as { error_detail: unknown })
            .error_detail;
        }
      }
    }
  } catch (_e) {
    existingDetails = [];
  }

  // Determine target relays to broadcast to
  let targetRelays: string[] = [];

  if (body.relays && Array.isArray(body.relays) && body.relays.length > 0) {
    targetRelays = body.relays;
  } else if (body.scope === "failed") {
    // Find relays where success was false
    if (Array.isArray(existingDetails) && existingDetails.length > 0) {
      targetRelays = existingDetails
        .filter(
          (r) =>
            r &&
            typeof r === "object" &&
            "relay" in r &&
            r.success === false &&
            typeof r.relay === "string",
        )
        .map((r) => r.relay);
    }
    // If no failed relays found in details, fallback to all rule target relays
    if (targetRelays.length === 0) {
      try {
        targetRelays =
          typeof logRecord.target_relays === "string"
            ? JSON.parse(logRecord.target_relays)
            : logRecord.target_relays;
      } catch (_e) {
        targetRelays = [];
      }
    }
  } else {
    // scope === "all"
    try {
      targetRelays =
        typeof logRecord.target_relays === "string"
          ? JSON.parse(logRecord.target_relays)
          : logRecord.target_relays;
    } catch (_e) {
      targetRelays = Array.isArray(existingDetails)
        ? existingDetails.map((r) => r.relay).filter(Boolean)
        : [];
    }
  }

  if (!targetRelays || targetRelays.length === 0) {
    return c.json(
      {
        success: false,
        error: "No target relays identified for reshare operation",
      },
      400,
    );
  }

  // Broadcast event to target relays
  const retryResults = await broadcastToRelays(targetRelays, signedEvent);

  // Merge delivery details with new publish results
  const updatedDetailsMap = new Map<string, RelayPublishResult>();
  if (Array.isArray(existingDetails)) {
    for (const item of existingDetails) {
      if (item && item.relay) {
        updatedDetailsMap.set(item.relay, item);
      }
    }
  }
  for (const newRes of retryResults) {
    updatedDetailsMap.set(newRes.relay, newRes);
  }

  const updatedDeliveryDetails = Array.from(updatedDetailsMap.values());
  const anySuccess = updatedDeliveryDetails.some((r) => r.success);
  const updatedStatus = anySuccess ? "SUCCESS" : "FAILED";
  const updatedDeliveryDetailsJson = JSON.stringify({
    error_detail: anySuccess ? null : existingErrorDetail,
    relay_results: updatedDeliveryDetails,
  });

  // Update record in database
  await c.env.DB.prepare(
    `UPDATE webhook_logs SET status = ?, delivery_details = ? WHERE id = ?`,
  )
    .bind(updatedStatus, updatedDeliveryDetailsJson, logId)
    .run();

  return c.json({
    success: true,
    message: `Reshared event to ${targetRelays.length} relay(s)`,
    status: updatedStatus,
    retryResults,
    delivery_details: updatedDeliveryDetails,
  });
});

// DELETE /api/v1/logs - Clear all execution logs for authenticated user
logsRouter.delete("/", async (c) => {
  const userPubkey = c.get("userPubkey");

  try {
    const deleteSql = `
      DELETE FROM webhook_logs 
      WHERE rule_id IN (SELECT id FROM rules WHERE user_pubkey = ?)
    `;
    const result = await c.env.DB.prepare(deleteSql).bind(userPubkey).run();

    return c.json({
      success: true,
      message: "Execution logs cleared successfully",
      deleted_count: result.meta.changes,
    });
  } catch (error) {
    return c.json(
      { success: false, error: "Failed to clear execution logs" },
      500,
    );
  }
});
