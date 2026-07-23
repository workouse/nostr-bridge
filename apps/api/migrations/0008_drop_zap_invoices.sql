-- Migration: 0008_drop_zap_invoices.sql
-- Description: Drop deprecated zap_invoices table as all invoice tracking is consolidated in billing_transactions.

DROP TABLE IF EXISTS zap_invoices;
