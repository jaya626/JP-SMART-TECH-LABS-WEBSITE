
-- =====================================================
-- JP SMART TECH LABS
-- Migration: 004_create_materials.sql
-- Purpose: 3D printing material management
-- =====================================================

-- 1. CREATE MATERIALS TABLE

CREATE TABLE public.materials (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),

    name VARCHAR(100) NOT NULL,

    slug VARCHAR(120) NOT NULL UNIQUE,

    description TEXT,

    properties JSONB NOT NULL DEFAULT '{}'::jsonb,

    image_url TEXT,

    is_active BOOLEAN NOT NULL DEFAULT TRUE,

    sort_order INTEGER NOT NULL DEFAULT 0,

    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),

    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),

    CONSTRAINT materials_name_not_empty
        CHECK (length(trim(name)) > 0),

    CONSTRAINT materials_slug_not_empty
        CHECK (length(trim(slug)) > 0),

    CONSTRAINT materials_properties_object
        CHECK (jsonb_typeof(properties) = 'object')
);

-- 2. CREATE INDEXES

CREATE INDEX idx_materials_active
ON public.materials(is_active);

CREATE INDEX idx_materials_sort_order
ON public.materials(sort_order);

-- 3. ENABLE ROW LEVEL SECURITY

ALTER TABLE public.materials
ENABLE ROW LEVEL SECURITY;

-- 4. PUBLIC CAN VIEW ACTIVE MATERIALS

CREATE POLICY "Anyone can view active materials"
ON public.materials
FOR SELECT
TO anon, authenticated
USING (
    is_active = TRUE
);

-- 5. SELLERS AND ADMINS CAN VIEW ALL MATERIALS

CREATE POLICY "Staff can view all materials"
ON public.materials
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

-- 6. SELLERS AND ADMINS CAN INSERT MATERIALS

CREATE POLICY "Staff can create materials"
ON public.materials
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

-- 7. SELLERS AND ADMINS CAN UPDATE MATERIALS

CREATE POLICY "Staff can update materials"
ON public.materials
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

-- 8. ADMINS ONLY CAN DELETE MATERIALS

CREATE POLICY "Admins can delete materials"
ON public.materials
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
ON public.materials
TO anon, authenticated;

GRANT INSERT, UPDATE, DELETE
ON public.materials
TO authenticated;
