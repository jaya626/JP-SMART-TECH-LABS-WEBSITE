
-- ==========================================
-- Migration 019: Services
-- ==========================================

CREATE TABLE public.services (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),

    name VARCHAR(150) NOT NULL,
    slug VARCHAR(180) NOT NULL UNIQUE,

    short_description VARCHAR(300),
    description TEXT,

    image_url TEXT,

    -- Pricing is optional because some services require quotations
    base_price_paise BIGINT,

    is_quote_required BOOLEAN NOT NULL DEFAULT TRUE,

    is_featured BOOLEAN NOT NULL DEFAULT FALSE,
    is_active BOOLEAN NOT NULL DEFAULT TRUE,

    sort_order INTEGER NOT NULL DEFAULT 0,

    seo_title VARCHAR(200),
    seo_description VARCHAR(320),

    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),

    CONSTRAINT services_name_check
        CHECK (LENGTH(TRIM(name)) > 0),

    CONSTRAINT services_slug_check
        CHECK (LENGTH(TRIM(slug)) > 0),

    CONSTRAINT services_price_check
        CHECK (
            base_price_paise IS NULL
            OR base_price_paise >= 0
        ),

    CONSTRAINT services_sort_order_check
        CHECK (sort_order >= 0)
);

-- ==========================================
-- Indexes
-- ==========================================

CREATE INDEX idx_services_active
ON public.services(is_active);

CREATE INDEX idx_services_featured
ON public.services(is_featured)
WHERE is_featured = TRUE;

CREATE INDEX idx_services_sort_order
ON public.services(sort_order);

-- ==========================================
-- Row Level Security
-- ==========================================

ALTER TABLE public.services ENABLE ROW LEVEL SECURITY;

-- Public can view active services
CREATE POLICY "Anyone can view active services"
ON public.services
FOR SELECT
TO anon, authenticated
USING (is_active = TRUE);

-- Staff can view all services
CREATE POLICY "Staff can view all services"
ON public.services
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

-- Staff can create services
CREATE POLICY "Staff can create services"
ON public.services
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

-- Staff can update services
CREATE POLICY "Staff can update services"
ON public.services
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

-- Only admins can delete services
CREATE POLICY "Admins can delete services"
ON public.services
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

-- Database privileges
GRANT SELECT ON public.services TO anon, authenticated;
GRANT INSERT, UPDATE, DELETE ON public.services TO authenticated;
