-- Migration: 0010_add_nip46_fields.sql
-- Description: Add nip46_bunker_uri column to rules table for NIP-46 remote signing support.

ALTER TABLE rules ADD COLUMN nip46_bunker_uri TEXT;
