-- =====================================================
-- Migration: 040_service_role_read_grants
-- Purpose: Let the backend's service-role client read the tables it queries.
--
-- The API reads these tables with the service-role key, but the role had no
-- SELECT grant on them ("permission denied"), so:
-- 1. store_settings: invoices and shipping labels failed with
--    "Unable to load the store details", and the Custom Print page fell back
--    to the default prices instead of the seller's prices.
-- 2. payments, orders: the Razorpay webhook could not match a payment to its
--    order (the backup path when the browser closes before confirming).
-- 3. service_requests: the seller inbox could not file older quote and
--    bulk-order requests.
--
-- Read access only. The service role bypasses RLS, so no policies change.
-- Safe to run more than once.
-- =====================================================

GRANT SELECT ON public.store_settings TO service_role;
GRANT SELECT ON public.payments TO service_role;
GRANT SELECT ON public.orders TO service_role;
GRANT SELECT ON public.service_requests TO service_role;
