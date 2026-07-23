-- Migration: 0004_add_post_type_and_nip51.sql
-- Description: Add post_type (for Nostr NIP specifications) and optional nip51_list_id to rules table.

ALTER TABLE rules ADD COLUMN post_type TEXT NOT NULL DEFAULT 'NOTE';
ALTER TABLE rules ADD COLUMN nip51_list_id TEXT;
