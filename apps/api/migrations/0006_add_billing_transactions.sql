-- Migration: 0006_add_billing_transactions.sql
-- Description: Create billing_transactions table to log top-ups, subscriptions, endpoint creation fees, and per-note usage.

CREATE TABLE IF NOT EXISTS billing_transactions (
    id TEXT PRIMARY KEY,
    user_pubkey TEXT NOT NULL,
    type TEXT NOT NULL, -- 'TOPUP', 'PREMIUM_PURCHASE', 'ENDPOINT_CREATION', 'WEBHOOK_SHARE'
    amount_sats INTEGER NOT NULL,
    description TEXT NOT NULL,
    reference_id TEXT,
    metadata TEXT,
    created_at TEXT NOT NULL DEFAULT (datetime('now')),
    FOREIGN KEY (user_pubkey) REFERENCES users(pubkey) ON DELETE CASCADE
);

CREATE INDEX IF NOT EXISTS idx_billing_transactions_user_pubkey ON billing_transactions(user_pubkey);
CREATE INDEX IF NOT EXISTS idx_billing_transactions_created_at ON billing_transactions(created_at);
