-- Migration: 0009_add_promo_codes.sql
-- Description: Create tables for promo codes and user claim audit trails, seeding PH1000 promo code.

CREATE TABLE IF NOT EXISTS promo_codes (
    code TEXT PRIMARY KEY,
    credit_amount INTEGER NOT NULL,
    max_claims INTEGER NOT NULL DEFAULT -1, -- -1 means unlimited
    active INTEGER NOT NULL DEFAULT 1,
    created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS user_promo_claims (
    id TEXT PRIMARY KEY,
    user_pubkey TEXT NOT NULL,
    promo_code TEXT NOT NULL,
    credits_awarded INTEGER NOT NULL,
    claimed_at TEXT NOT NULL DEFAULT (datetime('now')),
    FOREIGN KEY (user_pubkey) REFERENCES users(pubkey) ON DELETE CASCADE,
    FOREIGN KEY (promo_code) REFERENCES promo_codes(code) ON DELETE CASCADE,
    UNIQUE(user_pubkey, promo_code)
);

CREATE INDEX IF NOT EXISTS idx_user_promo_claims_user_pubkey ON user_promo_claims(user_pubkey);

-- Seed PH1000 promo code for Product Hunt launch giving 1,000 pay_go credits
INSERT OR IGNORE INTO promo_codes (code, credit_amount, max_claims, active)
VALUES ('PH1000', 1000, -1, 1);
