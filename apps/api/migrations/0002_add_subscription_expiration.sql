-- Migration: 0002_add_subscription_expiration.sql
-- Description: Add subscription_paid_at and subscription_expires_at to users table.

ALTER TABLE users ADD COLUMN subscription_paid_at TEXT;
ALTER TABLE users ADD COLUMN subscription_expires_at TEXT;
