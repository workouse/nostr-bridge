-- Migration: 0001_initial_schema.sql
-- Description: Create initial tables for users, rules, webhook_logs, and zap_invoices.

CREATE TABLE IF NOT EXISTS users (
    pubkey TEXT PRIMARY KEY,
    credit_balance INTEGER NOT NULL DEFAULT 0,
    subscription_tier TEXT NOT NULL DEFAULT 'FREE',
    total_shares_count INTEGER NOT NULL DEFAULT 0,
    total_endpoints_count INTEGER NOT NULL DEFAULT 0,
    created_at TEXT NOT NULL DEFAULT (datetime('now')),
    updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS rules (
    id TEXT PRIMARY KEY,
    user_pubkey TEXT NOT NULL,
    name TEXT NOT NULL,
    signing_type TEXT NOT NULL,
    encrypted_nsec TEXT,
    bot_pubkey TEXT,
    bot_privkey TEXT,
    template TEXT NOT NULL,
    condition_filter TEXT,
    target_relays TEXT NOT NULL,
    active INTEGER NOT NULL DEFAULT 1,
    created_at TEXT NOT NULL DEFAULT (datetime('now')),
    FOREIGN KEY (user_pubkey) REFERENCES users(pubkey) ON DELETE CASCADE
);

CREATE INDEX IF NOT EXISTS idx_rules_user_pubkey ON rules(user_pubkey);

CREATE TABLE IF NOT EXISTS webhook_logs (
    id TEXT PRIMARY KEY,
    rule_id TEXT NOT NULL,
    status TEXT NOT NULL,
    incoming_payload TEXT NOT NULL,
    generated_event TEXT,
    delivery_details TEXT NOT NULL,
    credits_deducted INTEGER NOT NULL DEFAULT 0,
    created_at TEXT NOT NULL DEFAULT (datetime('now')),
    FOREIGN KEY (rule_id) REFERENCES rules(id) ON DELETE CASCADE
);

CREATE INDEX IF NOT EXISTS idx_webhook_logs_rule_id ON webhook_logs(rule_id);
CREATE INDEX IF NOT EXISTS idx_webhook_logs_created_at ON webhook_logs(created_at);

CREATE TABLE IF NOT EXISTS zap_invoices (
    payment_hash TEXT PRIMARY KEY,
    user_pubkey TEXT NOT NULL,
    amount_sats INTEGER NOT NULL,
    status TEXT NOT NULL DEFAULT 'PENDING',
    created_at TEXT NOT NULL DEFAULT (datetime('now')),
    FOREIGN KEY (user_pubkey) REFERENCES users(pubkey) ON DELETE CASCADE
);

CREATE INDEX IF NOT EXISTS idx_zap_invoices_user_pubkey ON zap_invoices(user_pubkey);
