
-- =====================================================
-- JP SMART TECH LABS
-- Migration: 003_create_categories.sql
-- Purpose: Product category management
-- =====================================================

-- 1. CREATE PRODUCT CATEGORIES TABLE

CREATE TABLE public.categories (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),

    name VARCHAR(100) NOT NULL,

    slug VARCHAR(120) NOT NULL UNIQUE,

    description TEXT,

    image_url TEXT,

    is_active BOOLEAN NOT NULL DEFAULT TRUE,

    sort_order INTEGER NOT NULL DEFAULT 0,

    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),

    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),

    CONSTRAINT categories_name_not_empty
        CHECK (length(trim(name)) > 0),

    CONSTRAINT categories_slug_not_empty
        CHECK (length(trim(slug)) > 0)
);

-- 2. CREATE INDEXES

CREATE INDEX idx_categories_active
ON public.categories(is_active);

CREATE INDEX idx_categories_sort_order
ON public.categories(sort_order);

-- 3. ENABLE ROW LEVEL SECURITY

ALTER TABLE public.categories
ENABLE ROW LEVEL SECURITY;

-- 4. PUBLIC CAN VIEW ACTIVE CATEGORIES

CREATE POLICY "Anyone can view active categories"
ON public.categories
FOR SELECT
TO anon, authenticated
USING (
    is_active = TRUE
);

-- 5. SELLERS AND ADMINS CAN VIEW ALL CATEGORIES

CREATE POLICY "Staff can view all categories"
ON public.categories
FOR SELECT
TO authenticated
USING (
    EXISTS (
        SELECT 1
        FROM public.profiles
        WHERE profiles.id = (SELECT auth.uid())
        AND profiles.role IN ('seller', 'admin')
        AND profiles.is_active = TRUE
    )
);

-- 6. SELLERS AND ADMINS CAN INSERT CATEGORIES

CREATE POLICY "Staff can create categories"
ON public.categories
FOR INSERT
TO authenticated
WITH CHECK (
    EXISTS (
        SELECT 1
        FROM public.profiles
        WHERE profiles.id = (SELECT auth.uid())
        AND profiles.role IN ('seller', 'admin')
        AND profiles.is_active = TRUE
    )
);

-- 7. SELLERS AND ADMINS CAN UPDATE CATEGORIES

CREATE POLICY "Staff can update categories"
ON public.categories
FOR UPDATE
TO authenticated
USING (
    EXISTS (
        SELECT 1
        FROM public.profiles
        WHERE profiles.id = (SELECT auth.uid())
        AND profiles.role IN ('seller', 'admin')
        AND profiles.is_active = TRUE
    )
)
WITH CHECK (
    EXISTS (
        SELECT 1
        FROM public.profiles
        WHERE profiles.id = (SELECT auth.uid())
        AND profiles.role IN ('seller', 'admin')
        AND profiles.is_active = TRUE
    )
);

-- 8. ADMINS ONLY CAN DELETE CATEGORIES

CREATE POLICY "Admins can delete categories"
ON public.categories
FOR DELETE
TO authenticated
USING (
    EXISTS (
        SELECT 1
        FROM public.profiles
        WHERE profiles.id = (SELECT auth.uid())
        AND profiles.role = 'admin'
        AND profiles.is_active = TRUE
    )
);

-- 9. GRANT DATABASE PERMISSIONS

GRANT SELECT
ON public.categories
TO anon, authenticated;

GRANT INSERT, UPDATE, DELETE
ON public.categories
TO authenticated;
