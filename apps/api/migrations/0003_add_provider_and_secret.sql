-- Migration: 0003_add_provider_and_secret.sql
-- Description: Add provider identifier and optional webhook secret to rules table.

ALTER TABLE rules ADD COLUMN provider TEXT NOT NULL DEFAULT 'custom';
ALTER TABLE rules ADD COLUMN webhook_secret TEXT;
