-- ==========================================
-- 049: CUSTOMER NOTIFICATIONS AND OFFER ANNOUNCEMENTS
--
-- notifications: adds the types for "being prepared" and for offers.
-- notification_preferences: a customer who does not want offers. No row
--   means offers are wanted; order updates are always sent.
-- announcements: each offer or coupon a seller announced, with how many
--   customers it reached.
--
-- Only the API (service role) can use the two new tables.
-- Run after 048. Safe to run more than once. Changes no existing data.
-- ==========================================

ALTER TABLE public.notifications
    DROP CONSTRAINT IF EXISTS notifications_type_check;

ALTER TABLE public.notifications
    ADD CONSTRAINT notifications_type_check
    CHECK (
        notification_type IN (
            'order_placed',
            'order_confirmed',
            'order_processing',
            'order_shipped',
            'order_delivered',
            'order_cancelled',
            'payment_success',
            'payment_failed',
            'refund_processed',
            'service_request_submitted',
            'service_request_updated',
            'new_order_received',
            'general',
            'offer',
            'seller_orders',
            'seller_inbox',
            'seller_inventory',
            'seller_custom'
        )
    );

CREATE TABLE IF NOT EXISTS public.notification_preferences (
    user_id UUID PRIMARY KEY REFERENCES public.profiles (id) ON DELETE CASCADE,
    offers_email BOOLEAN NOT NULL DEFAULT TRUE,
    offers_web BOOLEAN NOT NULL DEFAULT TRUE,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.announcements (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    kind TEXT NOT NULL CHECK (kind IN ('coupon', 'banner')),
    reference_id UUID NOT NULL,
    title TEXT NOT NULL,
    message TEXT NOT NULL,
    website_count INTEGER NOT NULL DEFAULT 0,
    email_count INTEGER NOT NULL DEFAULT 0,
    created_by UUID REFERENCES public.profiles (id) ON DELETE SET NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS announcements_reference_idx
    ON public.announcements (reference_id, created_at DESC);

ALTER TABLE public.notification_preferences ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.announcements ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON public.notification_preferences, public.announcements FROM PUBLIC, anon, authenticated;
GRANT SELECT, INSERT, UPDATE ON public.notification_preferences, public.announcements TO service_role;
