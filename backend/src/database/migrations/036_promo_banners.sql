-- ==========================================
-- Migration 036: Home page offer banners (with coupon codes)
--                and missing foreign-key indexes
--
-- Sellers upload offer images on the Coupons page. Active banners
-- show as slides on the home page; a banner can show a coupon code
-- that shoppers copy at checkout.
--
-- Run the whole file once in the Supabase SQL editor
-- (open the raw file and copy everything, comments included).
-- ==========================================

CREATE TABLE IF NOT EXISTS public.promo_banners (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),

    title VARCHAR(120),
    subtitle VARCHAR(240),

    -- Path inside the public "promo-banners" storage bucket.
    image_path TEXT NOT NULL,

    -- Optional coupon shown on the slide (its code is public while active).
    coupon_id UUID REFERENCES public.coupons(id) ON DELETE SET NULL,

    -- Where the slide button goes: a site path ("/shop") or an https link.
    link_url VARCHAR(300),
    button_label VARCHAR(40),

    sort_order INTEGER NOT NULL DEFAULT 0,
    is_active BOOLEAN NOT NULL DEFAULT TRUE,
    starts_at TIMESTAMPTZ,
    ends_at TIMESTAMPTZ,

    created_by UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),

    CONSTRAINT promo_banners_link_check
        CHECK (link_url IS NULL OR link_url ~ '^(/[^/]|/$|https://)'),
    CONSTRAINT promo_banners_dates_check
        CHECK (ends_at IS NULL OR starts_at IS NULL OR ends_at > starts_at),
    CONSTRAINT promo_banners_path_check
        CHECK (image_path !~ '\.\.' AND length(image_path) <= 300)
);

CREATE INDEX IF NOT EXISTS idx_promo_banners_active_order
ON public.promo_banners (is_active, sort_order);

CREATE INDEX IF NOT EXISTS idx_promo_banners_coupon
ON public.promo_banners (coupon_id);

CREATE INDEX IF NOT EXISTS idx_promo_banners_created_by
ON public.promo_banners (created_by);

DROP TRIGGER IF EXISTS set_updated_at ON public.promo_banners;
CREATE TRIGGER set_updated_at
BEFORE UPDATE ON public.promo_banners
FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- ==========================================
-- Row Level Security: only active staff manage banners.
-- Shoppers read them through public_promo_banners() below.
-- ==========================================

ALTER TABLE public.promo_banners ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Staff manage promo banners" ON public.promo_banners;
CREATE POLICY "Staff manage promo banners"
ON public.promo_banners
FOR ALL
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

REVOKE ALL ON public.promo_banners FROM anon;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.promo_banners TO authenticated;

-- ==========================================
-- Public list for the home page: active, in date, newest order first.
-- Shows a coupon only while that coupon can still be used.
-- ==========================================

CREATE OR REPLACE FUNCTION public.public_promo_banners()
RETURNS TABLE (
    id UUID,
    title VARCHAR,
    subtitle VARCHAR,
    image_path TEXT,
    link_url VARCHAR,
    button_label VARCHAR,
    coupon_code VARCHAR,
    coupon_description TEXT,
    coupon_discount_type VARCHAR,
    coupon_discount_value BIGINT,
    coupon_min_order_paise BIGINT,
    coupon_expires_at TIMESTAMPTZ
)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
    SELECT
        b.id,
        b.title,
        b.subtitle,
        b.image_path,
        b.link_url,
        b.button_label,
        c.code,
        c.description,
        c.discount_type,
        c.discount_value,
        c.min_order_paise,
        c.expires_at
    FROM public.promo_banners b
    LEFT JOIN public.coupons c
           ON c.id = b.coupon_id
          AND c.is_active = TRUE
          AND c.starts_at <= NOW()
          AND (c.expires_at IS NULL OR c.expires_at > NOW())
          AND (c.max_uses IS NULL OR c.usage_count < c.max_uses)
    WHERE b.is_active = TRUE
      AND (b.starts_at IS NULL OR b.starts_at <= NOW())
      AND (b.ends_at IS NULL OR b.ends_at > NOW())
    ORDER BY b.sort_order ASC, b.created_at DESC
    LIMIT 12;
$$;

REVOKE ALL ON FUNCTION public.public_promo_banners() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.public_promo_banners() TO anon, authenticated;

-- ==========================================
-- Storage bucket for banner images (public read; the API uploads them).
-- ==========================================

INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES (
    'promo-banners',
    'promo-banners',
    TRUE,
    5242880, -- 5 MB
    ARRAY['image/jpeg', 'image/png', 'image/webp']
)
ON CONFLICT (id) DO NOTHING;

-- ==========================================
-- Missing indexes on foreign keys (Supabase performance advisor).
-- ==========================================

CREATE INDEX IF NOT EXISTS idx_inventory_movements_performed_by ON public.inventory_movements (performed_by);
CREATE INDEX IF NOT EXISTS idx_order_status_history_changed_by ON public.order_status_history (changed_by);
CREATE INDEX IF NOT EXISTS idx_refunds_requested_by ON public.refunds (requested_by);
CREATE INDEX IF NOT EXISTS idx_contact_messages_user_id ON public.contact_messages (user_id);
CREATE INDEX IF NOT EXISTS idx_product_reviews_order_item_id ON public.product_reviews (order_item_id);
CREATE INDEX IF NOT EXISTS idx_store_settings_updated_by ON public.store_settings (updated_by);
CREATE INDEX IF NOT EXISTS idx_business_expenses_created_by ON public.business_expenses (created_by);
