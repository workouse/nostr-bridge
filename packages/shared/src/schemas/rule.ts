import { z } from "zod";

export const SigningTypeSchema = z.enum([
  "EPHEMERAL",
  "USER_NSEC",
  "NIP_46",
  "BOT_ACCOUNT",
]);

export type SigningType = z.infer<typeof SigningTypeSchema>;

export const RuleSchema = z.object({
  id: z.string().uuid(),
  user_pubkey: z.string().length(64, "User pubkey must be 64 characters hex"),
  name: z.string().min(1, "Name must not be empty").max(100),
  signing_type: SigningTypeSchema,
  encrypted_nsec: z.string().nullable().optional(),
  bot_pubkey: z.string().length(64).nullable().optional(),
  bot_privkey: z.string().length(64).nullable().optional(),
  bot_account_id: z.string().nullable().optional(),
  receiver_npub: z.string().nullable().optional(),
  template: z.string().min(1, "Template is required"),
  condition_filter: z.string().nullable().optional(),
  target_relays: z.array(z.string().url("Must be a valid relay websocket URL")),
  provider: z.string().default("custom"),
  webhook_secret: z.string().nullable().optional(),
  post_type: z.string().default("NOTE"),
  nip51_list_id: z.string().nullable().optional(),
  nip46_bunker_uri: z.string().nullable().optional(),
  active: z.boolean(),
  created_at: z.string().or(z.date()),
});

export type Rule = z.infer<typeof RuleSchema>;
