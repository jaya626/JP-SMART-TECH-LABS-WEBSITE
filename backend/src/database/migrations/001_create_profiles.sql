
-- =====================================================
-- JP SMART TECH LABS
-- Migration: 001_create_profiles.sql
-- Purpose: User profiles and role management
-- =====================================================

-- 1. CREATE USER ROLE ENUM

CREATE TYPE public.app_role AS ENUM (
    'customer',
    'seller',
    'admin'
);

-- 2. CREATE PROFILES TABLE

CREATE TABLE public.profiles (
    id UUID PRIMARY KEY
        REFERENCES auth.users(id)
        ON DELETE CASCADE,

    full_name VARCHAR(100),

    email TEXT,

    phone VARCHAR(20),

    role public.app_role NOT NULL DEFAULT 'customer',

    avatar_url TEXT,

    is_active BOOLEAN NOT NULL DEFAULT TRUE,

    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),

    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 3. ENABLE ROW LEVEL SECURITY

ALTER TABLE public.profiles
ENABLE ROW LEVEL SECURITY;

-- 4. USERS CAN VIEW THEIR OWN PROFILE

CREATE POLICY "Users can view their own profile"
ON public.profiles
FOR SELECT
TO authenticated
USING (
    (SELECT auth.uid()) = id
);

-- 5. GRANT SELECT ACCESS

GRANT SELECT ON public.profiles TO authenticated;

-- 6. AUTOMATIC PROFILE CREATION FUNCTION

CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
BEGIN
    INSERT INTO public.profiles (
        id,
        full_name,
        email,
        role
    )
    VALUES (
        NEW.id,
        NEW.raw_user_meta_data ->> 'full_name',
        NEW.email,
        'customer'
    );

    RETURN NEW;
END;
$$;

-- 7. AUTH USER CREATION TRIGGER

CREATE TRIGGER on_auth_user_created
AFTER INSERT ON auth.users
FOR EACH ROW
EXECUTE FUNCTION public.handle_new_user();
