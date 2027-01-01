-- =====================================================
-- Migration: 050_bill_customer_address
-- Purpose: Print the customer's address on custom print bills.
--
-- A custom print request holds no address, so its bill uses the customer's
-- default saved address. Customers may read their own; for the seller's copy
-- the backend reads it with the service role, which had no SELECT grant.
-- Without this migration the seller's copy is made without the address.
--
-- Read access only. Safe to run more than once.
-- =====================================================

GRANT SELECT ON public.addresses TO service_role;
