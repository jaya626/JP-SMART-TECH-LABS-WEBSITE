
-- ==========================================
-- Migration 023: Coupons
-- ==========================================

CREATE TABLE public.coupons (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),

    code VARCHAR(50) NOT NULL UNIQUE,

    description TEXT,

    -- percentage = basis points (1000 = 10%)
    -- fixed = amount in paise
    discount_type VARCHAR(20) NOT NULL,

    discount_value BIGINT NOT NULL,

    max_discount_paise BIGINT,

    min_order_paise BIGINT NOT NULL DEFAULT 0,

    max_uses INTEGER,

    max_uses_per_user INTEGER NOT NULL DEFAULT 1,

    usage_count INTEGER NOT NULL DEFAULT 0,

    starts_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),

    expires_at TIMESTAMPTZ,

    is_active BOOLEAN NOT NULL DEFAULT TRUE,

    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),

    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),

    CONSTRAINT coupons_code_format_check
        CHECK (
            code = UPPER(TRIM(code))
            AND code ~ '^[A-Z0-9_-]+$'
        ),

    CONSTRAINT coupons_discount_type_check
        CHECK (discount_type IN ('percentage', 'fixed')),

    CONSTRAINT coupons_discount_value_check
        CHECK (
            discount_value > 0
            AND (
                (discount_type = 'percentage' AND discount_value <= 10000)
                OR discount_type = 'fixed'
            )
        ),

    CONSTRAINT coupons_max_discount_check
        CHECK (
            max_discount_paise IS NULL
            OR max_discount_paise > 0
        ),

    CONSTRAINT coupons_min_order_check
        CHECK (min_order_paise >= 0),

    CONSTRAINT coupons_max_uses_check
        CHECK (max_uses IS NULL OR max_uses > 0),

    CONSTRAINT coupons_per_user_check
        CHECK (max_uses_per_user > 0),

    CONSTRAINT coupons_usage_count_check
        CHECK (
            usage_count >= 0
            AND (max_uses IS NULL OR usage_count <= max_uses)
        ),

    CONSTRAINT coupons_expiry_check
        CHECK (expires_at IS NULL OR expires_at > starts_at)
);

-- ==========================================
-- Indexes
-- ==========================================

CREATE INDEX idx_coupons_active
ON public.coupons(is_active);

CREATE INDEX idx_coupons_validity
ON public.coupons(starts_at, expires_at);

-- ==========================================
-- Row Level Security
-- ==========================================

ALTER TABLE public.coupons ENABLE ROW LEVEL SECURITY;

-- Active staff can view all coupons
CREATE POLICY "Staff can view coupons"
ON public.coupons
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

-- Active staff can create coupons
CREATE POLICY "Staff can create coupons"
ON public.coupons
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

-- Active staff can update coupons
CREATE POLICY "Staff can update coupons"
ON public.coupons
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

-- Only admins can delete coupons
CREATE POLICY "Admins can delete coupons"
ON public.coupons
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
GRANT SELECT, INSERT, UPDATE, DELETE
ON public.coupons
TO authenticated;
