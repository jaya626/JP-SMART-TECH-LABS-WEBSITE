
-- =====================================================
-- JP SMART TECH LABS
-- Migration: 002_create_addresses.sql
-- Purpose: Customer delivery address management
-- =====================================================

-- 1. CREATE ADDRESS TYPE ENUM

CREATE TYPE public.address_type AS ENUM (
    'home',
    'work',
    'other'
);

-- 2. CREATE CUSTOMER ADDRESSES TABLE

CREATE TABLE public.addresses (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),

    user_id UUID NOT NULL
        REFERENCES public.profiles(id)
        ON DELETE CASCADE,

    address_type public.address_type NOT NULL DEFAULT 'home',

    full_name VARCHAR(100) NOT NULL,

    phone VARCHAR(20) NOT NULL,

    address_line1 VARCHAR(255) NOT NULL,

    address_line2 VARCHAR(255),

    landmark VARCHAR(150),

    city VARCHAR(100) NOT NULL,

    state VARCHAR(100) NOT NULL,

    postal_code VARCHAR(10) NOT NULL,

    country VARCHAR(100) NOT NULL DEFAULT 'India',

    is_default BOOLEAN NOT NULL DEFAULT FALSE,

    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),

    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 3. CREATE INDEX FOR USER LOOKUPS

CREATE INDEX idx_addresses_user_id
ON public.addresses(user_id);

-- 4. ENABLE ROW LEVEL SECURITY

ALTER TABLE public.addresses
ENABLE ROW LEVEL SECURITY;

-- 5. USERS CAN VIEW THEIR OWN ADDRESSES

CREATE POLICY "Users can view their own addresses"
ON public.addresses
FOR SELECT
TO authenticated
USING (
    (SELECT auth.uid()) = user_id
);

-- 6. USERS CAN ADD THEIR OWN ADDRESSES

CREATE POLICY "Users can insert their own addresses"
ON public.addresses
FOR INSERT
TO authenticated
WITH CHECK (
    (SELECT auth.uid()) = user_id
);

-- 7. USERS CAN UPDATE THEIR OWN ADDRESSES

CREATE POLICY "Users can update their own addresses"
ON public.addresses
FOR UPDATE
TO authenticated
USING (
    (SELECT auth.uid()) = user_id
)
WITH CHECK (
    (SELECT auth.uid()) = user_id
);

-- 8. USERS CAN DELETE THEIR OWN ADDRESSES

CREATE POLICY "Users can delete their own addresses"
ON public.addresses
FOR DELETE
TO authenticated
USING (
    (SELECT auth.uid()) = user_id
);

-- 9. GRANT REQUIRED PERMISSIONS

GRANT SELECT, INSERT, UPDATE, DELETE
ON public.addresses
TO authenticated;
