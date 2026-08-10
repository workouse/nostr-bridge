-- Migration: 0012_add_receiver_npub_to_rules.sql
-- Description: Add optional receiver_npub column to rules table for NIP-17 Direct Message event targets.

ALTER TABLE rules ADD COLUMN receiver_npub TEXT;
