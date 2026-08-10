import { z } from "zod";
import { UserSchema, SubscriptionTierSchema } from "./schemas/user";
import { RuleSchema, SigningTypeSchema } from "./schemas/rule";
import {
  WebhookLogSchema,
  WebhookLogStatusSchema,
  ExecutionErrorStageSchema,
  ExecutionErrorDetailSchema,
} from "./schemas/log";
import { ZapInvoiceSchema, InvoiceStatusSchema } from "./schemas/invoice";
import {
  BillingTransactionSchema,
  TransactionTypeSchema,
  TransactionStatusSchema,
} from "./schemas/billing";

export {
  UserSchema,
  SubscriptionTierSchema,
  RuleSchema,
  SigningTypeSchema,
  WebhookLogSchema,
  WebhookLogStatusSchema,
  ExecutionErrorStageSchema,
  ExecutionErrorDetailSchema,
  ZapInvoiceSchema,
  InvoiceStatusSchema,
  BillingTransactionSchema,
  TransactionTypeSchema,
  TransactionStatusSchema,
};

export type User = z.infer<typeof UserSchema>;
export type SubscriptionTier = z.infer<typeof SubscriptionTierSchema>;
export type Rule = z.infer<typeof RuleSchema>;
export type SigningType = z.infer<typeof SigningTypeSchema>;
export type WebhookLog = z.infer<typeof WebhookLogSchema>;
export type WebhookLogStatus = z.infer<typeof WebhookLogStatusSchema>;
export type ExecutionErrorStage = z.infer<typeof ExecutionErrorStageSchema>;
export type ExecutionErrorDetail = z.infer<typeof ExecutionErrorDetailSchema>;
export type ZapInvoice = z.infer<typeof ZapInvoiceSchema>;
export type InvoiceStatus = z.infer<typeof InvoiceStatusSchema>;
export type BillingTransaction = z.infer<typeof BillingTransactionSchema>;
export type TransactionType = z.infer<typeof TransactionTypeSchema>;
export type TransactionStatus = z.infer<typeof TransactionStatusSchema>;

export * from "./mapping";
export * from "./pricing";
export * from "./providers";
export * from "./nips";
export * from "./schemas/billing";
export * from "./schemas/bot-account";
