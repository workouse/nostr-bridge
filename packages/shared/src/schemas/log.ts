import { z } from "zod";

export const WebhookLogStatusSchema = z.enum([
  "SUCCESS",
  "FAILED",
  "SKIPPED",
  "PARTIAL",
]);

export const ExecutionErrorStageSchema = z.enum([
  "WEBHOOK_VERIFICATION",
  "QUOTA_CHECK",
  "BODY_READ",
  "CONDITION_EVALUATION",
  "TEMPLATE_COMPILATION",
  "EVENT_SIGNING",
  "RELAY_BROADCAST",
  "SYSTEM_ERROR",
]);

export const ExecutionErrorDetailSchema = z.object({
  stage: ExecutionErrorStageSchema,
  error: z.string(),
  code: z.string().optional(),
  timestamp: z.string().optional(),
  details: z.record(z.unknown()).optional(),
});

export type ExecutionErrorStage = z.infer<typeof ExecutionErrorStageSchema>;
export type ExecutionErrorDetail = z.infer<typeof ExecutionErrorDetailSchema>;

export const WebhookLogSchema = z.object({
  id: z.string().uuid(),
  rule_id: z.string().uuid(),
  status: WebhookLogStatusSchema,
  incoming_payload: z.string(),
  generated_event: z.string().nullable().optional(),
  delivery_details: z.string(), // JSON string representing relay dispatch success/errors or execution error detail
  credits_deducted: z.number().int().nonnegative(),
  created_at: z.string().or(z.date()),
});
