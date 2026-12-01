
-- ==========================================
-- Migration 024: Coupon Usage
-- ==========================================

CREATE TABLE public.coupon_usage (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),

    coupon_id UUID NOT NULL
        REFERENCES public.coupons(id) ON DELETE RESTRICT,

    user_id UUID NOT NULL
        REFERENCES public.profiles(id) ON DELETE RESTRICT,

    order_id UUID NOT NULL UNIQUE
        REFERENCES public.orders(id) ON DELETE RESTRICT,

    discount_amount_paise BIGINT NOT NULL,

    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),

    CONSTRAINT coupon_usage_discount_check
        CHECK (discount_amount_paise > 0),

    -- One customer can redeem a given coupon only once per order
    CONSTRAINT coupon_usage_unique_redemption
        UNIQUE (coupon_id, user_id, order_id)
);

-- ==========================================
-- Indexes
-- ==========================================

CREATE INDEX idx_coupon_usage_coupon_id
ON public.coupon_usage(coupon_id);

CREATE INDEX idx_coupon_usage_user_id
ON public.coupon_usage(user_id);

CREATE INDEX idx_coupon_usage_created_at
ON public.coupon_usage(created_at DESC);

-- ==========================================
-- Row Level Security
-- ==========================================

ALTER TABLE public.coupon_usage ENABLE ROW LEVEL SECURITY;

-- Customers can view their own coupon usage
CREATE POLICY "Customers can view own coupon usage"
ON public.coupon_usage
FOR SELECT
TO authenticated
USING (
    user_id = (SELECT auth.uid())
    AND EXISTS (
        SELECT 1
        FROM public.profiles
        WHERE profiles.id = (SELECT auth.uid())
          AND profiles.role = 'customer'
          AND profiles.is_active = TRUE
    )
);

-- Active staff can view all coupon usage
CREATE POLICY "Staff can view all coupon usage"
ON public.coupon_usage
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

-- Coupon redemption records are created only by trusted backend transactions.
GRANT SELECT ON public.coupon_usage TO authenticated;
