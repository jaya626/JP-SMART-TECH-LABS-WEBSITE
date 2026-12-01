
-- =====================================================
-- JP SMART TECH LABS
-- Migration: 007_create_product_materials.sql
-- Purpose: Connect products with printing materials
-- =====================================================

-- 1. CREATE PRODUCT MATERIALS TABLE

CREATE TABLE public.product_materials (
    product_id UUID NOT NULL
        REFERENCES public.products(id)
        ON DELETE CASCADE,

    material_id UUID NOT NULL
        REFERENCES public.materials(id)
        ON DELETE RESTRICT,

    additional_price_paise BIGINT NOT NULL DEFAULT 0,

    is_active BOOLEAN NOT NULL DEFAULT TRUE,

    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),

    CONSTRAINT product_materials_pkey
        PRIMARY KEY (product_id, material_id),

    CONSTRAINT product_materials_price_valid
        CHECK (additional_price_paise >= 0)
);

-- 2. CREATE INDEXES

CREATE INDEX idx_product_materials_material_id
ON public.product_materials(material_id);

CREATE INDEX idx_product_materials_active
ON public.product_materials(is_active);

-- 3. ENABLE ROW LEVEL SECURITY

ALTER TABLE public.product_materials
ENABLE ROW LEVEL SECURITY;

-- 4. PUBLIC CAN VIEW ACTIVE PRODUCT-MATERIAL OPTIONS

CREATE POLICY "Anyone can view active product materials"
ON public.product_materials
FOR SELECT
TO anon, authenticated
USING (
    is_active = TRUE
    AND EXISTS (
        SELECT 1
        FROM public.products
        WHERE products.id = product_materials.product_id
        AND products.status = 'active'
    )
    AND EXISTS (
        SELECT 1
        FROM public.materials
        WHERE materials.id = product_materials.material_id
        AND materials.is_active = TRUE
    )
);

-- 5. STAFF CAN VIEW ALL PRODUCT-MATERIAL OPTIONS

CREATE POLICY "Staff can view all product materials"
ON public.product_materials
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

-- 6. STAFF CAN CREATE PRODUCT-MATERIAL OPTIONS

CREATE POLICY "Staff can create product materials"
ON public.product_materials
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

-- 7. STAFF CAN UPDATE PRODUCT-MATERIAL OPTIONS

CREATE POLICY "Staff can update product materials"
ON public.product_materials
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

-- 8. ADMINS CAN DELETE PRODUCT-MATERIAL OPTIONS

CREATE POLICY "Admins can delete product materials"
ON public.product_materials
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
ON public.product_materials
TO anon, authenticated;

GRANT INSERT, UPDATE, DELETE
ON public.product_materials
TO authenticated;
