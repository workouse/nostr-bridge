import { z } from "zod";

export const SubscriptionTierSchema = z.enum(["FREE", "PREMIUM", "PAY_GO"]);

export const UserSchema = z.object({
  pubkey: z.string().length(64, "Pubkey must be 64 characters hex"),
  credit_balance: z
    .number()
    .int()
    .nonnegative("Credit balance cannot be negative"),
  subscription_tier: SubscriptionTierSchema,
  total_shares_count: z.number().int().nonnegative(),
  total_endpoints_count: z.number().int().nonnegative(),
  subscription_paid_at: z.string().or(z.date()).nullable().optional(),
  subscription_expires_at: z.string().or(z.date()).nullable().optional(),
  created_at: z.string().or(z.date()),
  updated_at: z.string().or(z.date()),
});
