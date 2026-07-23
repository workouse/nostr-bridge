-- Migration: 0007_add_status_and_payment_fields_to_billing_transactions.sql
-- Description: Add status, payment_hash, verify_url, and updated_at columns to billing_transactions table.

ALTER TABLE billing_transactions ADD COLUMN status TEXT NOT NULL DEFAULT 'PAID';
ALTER TABLE billing_transactions ADD COLUMN payment_hash TEXT;
ALTER TABLE billing_transactions ADD COLUMN verify_url TEXT;
ALTER TABLE billing_transactions ADD COLUMN updated_at TEXT NOT NULL DEFAULT (datetime('now'));

CREATE INDEX IF NOT EXISTS idx_billing_transactions_payment_hash ON billing_transactions(payment_hash);
CREATE INDEX IF NOT EXISTS idx_billing_transactions_status ON billing_transactions(status);
