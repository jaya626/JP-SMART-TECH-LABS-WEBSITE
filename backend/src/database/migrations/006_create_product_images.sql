
-- =====================================================
-- JP SMART TECH LABS
-- Migration: 006_create_product_images.sql
-- Purpose: Product image management
-- =====================================================

-- 1. CREATE PRODUCT IMAGES TABLE

CREATE TABLE public.product_images (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),

    product_id UUID NOT NULL
        REFERENCES public.products(id)
        ON DELETE CASCADE,

    storage_path TEXT NOT NULL,

    alt_text VARCHAR(255),

    is_primary BOOLEAN NOT NULL DEFAULT FALSE,

    sort_order INTEGER NOT NULL DEFAULT 0,

    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),

    CONSTRAINT product_images_storage_path_not_empty
        CHECK (length(trim(storage_path)) > 0)
);

-- 2. CREATE INDEXES

CREATE INDEX idx_product_images_product_id
ON public.product_images(product_id);

CREATE INDEX idx_product_images_sort_order
ON public.product_images(product_id, sort_order);

-- 3. ENSURE ONE PRIMARY IMAGE PER PRODUCT

CREATE UNIQUE INDEX idx_product_images_one_primary
ON public.product_images(product_id)
WHERE is_primary = TRUE;

-- 4. ENABLE ROW LEVEL SECURITY

ALTER TABLE public.product_images
ENABLE ROW LEVEL SECURITY;

-- 5. PUBLIC CAN VIEW IMAGES OF ACTIVE PRODUCTS

CREATE POLICY "Anyone can view active product images"
ON public.product_images
FOR SELECT
TO anon, authenticated
USING (
    EXISTS (
        SELECT 1
        FROM public.products
        WHERE products.id = product_images.product_id
        AND products.status = 'active'
    )
);

-- 6. STAFF CAN VIEW ALL PRODUCT IMAGES

CREATE POLICY "Staff can view all product images"
ON public.product_images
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

-- 7. STAFF CAN ADD PRODUCT IMAGES

CREATE POLICY "Staff can insert product images"
ON public.product_images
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

-- 8. STAFF CAN UPDATE PRODUCT IMAGES

CREATE POLICY "Staff can update product images"
ON public.product_images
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

-- 9. ADMINS CAN DELETE PRODUCT IMAGES

CREATE POLICY "Admins can delete product images"
ON public.product_images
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

-- 10. GRANT DATABASE PERMISSIONS

GRANT SELECT
ON public.product_images
TO anon, authenticated;

GRANT INSERT, UPDATE, DELETE
ON public.product_images
TO authenticated;
