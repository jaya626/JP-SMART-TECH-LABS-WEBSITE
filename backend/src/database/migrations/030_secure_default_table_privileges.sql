-- Migration 030: Secure default privileges for public tables

BEGIN;

ALTER DEFAULT PRIVILEGES
FOR ROLE postgres
IN SCHEMA public
REVOKE MAINTAIN, REFERENCES, TRIGGER, TRUNCATE
ON TABLES
FROM anon, authenticated;

COMMIT;