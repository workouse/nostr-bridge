import { z } from "zod";

export const WebhookLogStatusSchema = z.enum(["SUCCESS", "FAILED", "PARTIAL"]);

export const WebhookLogSchema = z.object({
  id: z.string().uuid(),
  rule_id: z.string().uuid(),
  status: WebhookLogStatusSchema,
  incoming_payload: z.string(),
  generated_event: z.string().nullable().optional(),
  delivery_details: z.string(), // JSON string representing relay dispatch success/errors
  credits_deducted: z.number().int().nonnegative(),
  created_at: z.string().or(z.date()),
});
