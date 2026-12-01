-- Migration 029: Revoke unnecessary client privileges

BEGIN;

REVOKE TRUNCATE, TRIGGER, REFERENCES
ON ALL TABLES IN SCHEMA public
FROM anon, authenticated;

COMMIT;