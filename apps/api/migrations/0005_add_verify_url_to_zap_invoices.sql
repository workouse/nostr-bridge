-- Migration: Add verify_url to zap_invoices table for LNURL verification tracking
ALTER TABLE zap_invoices ADD COLUMN verify_url TEXT;
