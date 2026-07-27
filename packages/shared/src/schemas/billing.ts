import { z } from "zod";

export const TransactionTypeSchema = z.enum([
  "TOPUP",
  "PREMIUM_PURCHASE",
  "ENDPOINT_CREATION",
  "WEBHOOK_SHARE",
  "PROMO_CLAIM",
]);

export type TransactionType = z.infer<typeof TransactionTypeSchema>;

export const TransactionStatusSchema = z.enum(["PENDING", "PAID", "FAILED"]);

export type TransactionStatus = z.infer<typeof TransactionStatusSchema>;

export const BillingTransactionSchema = z.object({
  id: z.string(),
  user_pubkey: z.string(),
  type: TransactionTypeSchema,
  status: TransactionStatusSchema.default("PAID"),
  amount_sats: z.number().int(),
  description: z.string(),
  payment_hash: z.string().nullable().optional(),
  verify_url: z.string().nullable().optional(),
  reference_id: z.string().nullable().optional(),
  metadata: z.record(z.unknown()).nullable().optional(),
  created_at: z.string(),
  updated_at: z.string(),
});

export type BillingTransaction = z.infer<typeof BillingTransactionSchema>;

export const ClaimPromoSchema = z.object({
  code: z
    .string()
    .min(1, "Promo code is required")
    .transform((val) => val.trim().toUpperCase()),
});

export type ClaimPromoInput = z.infer<typeof ClaimPromoSchema>;

export const ClaimPromoResponseSchema = z.object({
  success: z.boolean(),
  message: z.string().optional(),
  creditsAdded: z.number().optional(),
  newBalance: z.number().optional(),
  error: z.string().optional(),
});

export type ClaimPromoResponse = z.infer<typeof ClaimPromoResponseSchema>;
