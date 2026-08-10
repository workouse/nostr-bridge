-- Migration: 0013_add_bot_accounts.sql
-- Description: Create bot_accounts table for dedicated Nostr identities and link to rules table.

CREATE TABLE IF NOT EXISTS bot_accounts (
    id TEXT PRIMARY KEY,
    user_pubkey TEXT NOT NULL,
    name TEXT NOT NULL,
    bot_pubkey TEXT NOT NULL,
    bot_npub TEXT NOT NULL,
    encrypted_bot_privkey TEXT NOT NULL,
    created_at TEXT NOT NULL DEFAULT (datetime('now')),
    updated_at TEXT NOT NULL DEFAULT (datetime('now')),
    FOREIGN KEY (user_pubkey) REFERENCES users(pubkey) ON DELETE CASCADE
);

CREATE INDEX IF NOT EXISTS idx_bot_accounts_user_pubkey ON bot_accounts(user_pubkey);

ALTER TABLE rules ADD COLUMN bot_account_id TEXT REFERENCES bot_accounts(id) ON DELETE SET NULL;
