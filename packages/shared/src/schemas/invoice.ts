import { z } from "zod";

export const InvoiceStatusSchema = z.enum(["PENDING", "PAID", "EXPIRED"]);

export const ZapInvoiceSchema = z.object({
  payment_hash: z.string().min(1),
  user_pubkey: z.string().length(64, "User pubkey must be 64 characters hex"),
  amount_sats: z.number().int().positive("Amount must be positive"),
  status: InvoiceStatusSchema,
  created_at: z.string().or(z.date()),
});
