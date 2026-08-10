import { z } from "zod";

export const BotAccountSchema = z.object({
  id: z.string().uuid(),
  user_pubkey: z.string().length(64, "User pubkey must be 64 characters hex"),
  name: z.string().min(1, "Name must not be empty").max(100),
  bot_pubkey: z.string().length(64, "Bot pubkey must be 64 characters hex"),
  bot_npub: z.string().min(1, "Bot npub must not be empty"),
  created_at: z.string().or(z.date()),
  updated_at: z.string().or(z.date()),
});

export type BotAccount = z.infer<typeof BotAccountSchema>;

export const CreateBotAccountInputSchema = z.object({
  name: z.string().min(1, "Bot account name must not be empty").max(100),
});

export type CreateBotAccountInput = z.infer<typeof CreateBotAccountInputSchema>;
