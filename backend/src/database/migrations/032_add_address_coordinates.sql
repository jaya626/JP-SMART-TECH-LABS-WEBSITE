-- =====================================================
-- JP SMART TECH LABS
-- Migration: 032_add_address_coordinates.sql
-- Purpose: Store the map location captured by
--          "Use live location" on saved addresses.
-- =====================================================

ALTER TABLE public.addresses
    ADD COLUMN IF NOT EXISTS latitude NUMERIC(9, 6),
    ADD COLUMN IF NOT EXISTS longitude NUMERIC(9, 6);

ALTER TABLE public.addresses
    DROP CONSTRAINT IF EXISTS addresses_coordinates_check;

-- Both or neither, and within valid ranges.
ALTER TABLE public.addresses
    ADD CONSTRAINT addresses_coordinates_check CHECK (
        (latitude IS NULL AND longitude IS NULL)
        OR (
            latitude BETWEEN -90 AND 90
            AND longitude BETWEEN -180 AND 180
        )
    );
