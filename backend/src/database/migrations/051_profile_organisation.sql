-- =====================================================
-- Migration: 051_profile_organisation
-- Purpose: Customers can add their organisation (optional) to their account.
--          It is printed on their invoices.
--
-- Written by the backend only, like the other profile details. Until this is
-- run the website works as before, without the organisation.
-- Safe to run more than once.
-- =====================================================

ALTER TABLE public.profiles
    ADD COLUMN IF NOT EXISTS organisation VARCHAR(150);
