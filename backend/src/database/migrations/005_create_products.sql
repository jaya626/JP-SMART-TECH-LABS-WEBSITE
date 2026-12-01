
-- =====================================================
-- JP SMART TECH LABS
-- Migration: 005_create_products.sql
-- Purpose: Ecommerce product catalogue
-- =====================================================

-- 1. CREATE PRODUCT STATUS ENUM

CREATE TYPE public.product_status AS ENUM (
    'draft',
    'active',
    'archived'
);

-- 2. CREATE PRODUCTS TABLE

CREATE TABLE public.products (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),

    category_id UUID NOT NULL
        REFERENCES public.categories(id)
        ON DELETE RESTRICT,

    name VARCHAR(200) NOT NULL,

    slug VARCHAR(220) NOT NULL UNIQUE,

    sku VARCHAR(100) NOT NULL UNIQUE,

    short_description VARCHAR(500),

    description TEXT,

    base_price_paise BIGINT NOT NULL,

    sale_price_paise BIGINT,

    status public.product_status NOT NULL DEFAULT 'draft',

    is_featured BOOLEAN NOT NULL DEFAULT FALSE,

    is_customizable BOOLEAN NOT NULL DEFAULT FALSE,

    weight_grams INTEGER,

    length_mm NUMERIC(10,2),

    width_mm NUMERIC(10,2),

    height_mm NUMERIC(10,2),

    seo_title VARCHAR(200),

    seo_description VARCHAR(500),

    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),

    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),

    CONSTRAINT products_name_not_empty
        CHECK (length(trim(name)) > 0),

    CONSTRAINT products_slug_not_empty
        CHECK (length(trim(slug)) > 0),

    CONSTRAINT products_sku_not_empty
        CHECK (length(trim(sku)) > 0),

    CONSTRAINT products_base_price_positive
        CHECK (base_price_paise >= 0),

    CONSTRAINT products_sale_price_valid
        CHECK (
            sale_price_paise IS NULL
            OR (
                sale_price_paise >= 0
                AND sale_price_paise <= base_price_paise
            )
        ),

    CONSTRAINT products_weight_positive
        CHECK (weight_grams IS NULL OR weight_grams > 0),

    CONSTRAINT products_dimensions_positive
        CHECK (
            (length_mm IS NULL OR length_mm > 0)
            AND (width_mm IS NULL OR width_mm > 0)
            AND (height_mm IS NULL OR height_mm > 0)
        )
);

-- 3. CREATE INDEXES

CREATE INDEX idx_products_category_id
ON public.products(category_id);

CREATE INDEX idx_products_status
ON public.products(status);

CREATE INDEX idx_products_featured
ON public.products(is_featured)
WHERE is_featured = TRUE;

CREATE INDEX idx_products_created_at
ON public.products(created_at DESC);

-- 4. ENABLE ROW LEVEL SECURITY

ALTER TABLE public.products
ENABLE ROW LEVEL SECURITY;

-- 5. PUBLIC CAN VIEW ACTIVE PRODUCTS

CREATE POLICY "Anyone can view active products"
ON public.products
FOR SELECT
TO anon, authenticated
USING (
    status = 'active'
);

-- 6. SELLERS AND ADMINS CAN VIEW ALL PRODUCTS

CREATE POLICY "Staff can view all products"
ON public.products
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

-- 7. SELLERS AND ADMINS CAN CREATE PRODUCTS

CREATE POLICY "Staff can create products"
ON public.products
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

-- 8. SELLERS AND ADMINS CAN UPDATE PRODUCTS

CREATE POLICY "Staff can update products"
ON public.products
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

-- 9. ADMINS ONLY CAN DELETE PRODUCTS

CREATE POLICY "Admins can delete products"
ON public.products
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
ON public.products
TO anon, authenticated;

GRANT INSERT, UPDATE, DELETE
ON public.products
TO authenticated;
