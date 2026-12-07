
-- ==========================================
-- Migration 031: Allow backend contact form inserts
-- ==========================================
-- The public contact form (POST /api/v1/contact) stores messages through
-- the backend's service-role client. Migrations 029/030 removed the
-- service role's table privileges, so the insert was refused.
--
-- Only INSERT is granted: the backend never reads, edits or deletes
-- contact messages. Visitors (anon/authenticated) still cannot insert
-- directly; staff keep their existing SELECT/UPDATE access via RLS.

GRANT INSERT ON public.contact_messages TO service_role;
