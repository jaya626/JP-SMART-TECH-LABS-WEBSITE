
-- ==========================================
-- Migration 022: Notifications
-- ==========================================

CREATE TABLE public.notifications (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),

    user_id UUID NOT NULL
        REFERENCES public.profiles(id) ON DELETE CASCADE,

    notification_type VARCHAR(50) NOT NULL,

    title VARCHAR(200) NOT NULL,

    message TEXT NOT NULL,

    reference_type VARCHAR(50),

    reference_id UUID,

    metadata JSONB NOT NULL DEFAULT '{}'::JSONB,

    is_read BOOLEAN NOT NULL DEFAULT FALSE,

    read_at TIMESTAMPTZ,

    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),

    CONSTRAINT notifications_type_check
        CHECK (
            notification_type IN (
                'order_placed',
                'order_confirmed',
                'order_shipped',
                'order_delivered',
                'order_cancelled',
                'payment_success',
                'payment_failed',
                'refund_processed',
                'service_request_submitted',
                'service_request_updated',
                'new_order_received',
                'general'
            )
        ),

    CONSTRAINT notifications_title_check
        CHECK (LENGTH(TRIM(title)) > 0),

    CONSTRAINT notifications_message_check
        CHECK (LENGTH(TRIM(message)) > 0),

    CONSTRAINT notifications_metadata_check
        CHECK (jsonb_typeof(metadata) = 'object'),

    CONSTRAINT notifications_read_state_check
        CHECK (
            (is_read = FALSE AND read_at IS NULL)
            OR
            (is_read = TRUE AND read_at IS NOT NULL)
        )
);

-- ==========================================
-- Indexes
-- ==========================================

CREATE INDEX idx_notifications_user_id
ON public.notifications(user_id);

CREATE INDEX idx_notifications_unread
ON public.notifications(user_id, created_at DESC)
WHERE is_read = FALSE;

CREATE INDEX idx_notifications_created_at
ON public.notifications(created_at DESC);

-- ==========================================
-- Row Level Security
-- ==========================================

ALTER TABLE public.notifications ENABLE ROW LEVEL SECURITY;

-- Users can view their own notifications
CREATE POLICY "Users can view own notifications"
ON public.notifications
FOR SELECT
TO authenticated
USING (
    user_id = (SELECT auth.uid())
    AND EXISTS (
        SELECT 1
        FROM public.profiles
        WHERE profiles.id = (SELECT auth.uid())
          AND profiles.is_active = TRUE
    )
);

-- Users can mark their own notifications as read
CREATE POLICY "Users can update own notifications"
ON public.notifications
FOR UPDATE
TO authenticated
USING (
    user_id = (SELECT auth.uid())
    AND EXISTS (
        SELECT 1
        FROM public.profiles
        WHERE profiles.id = (SELECT auth.uid())
          AND profiles.is_active = TRUE
    )
)
WITH CHECK (
    user_id = (SELECT auth.uid())
    AND EXISTS (
        SELECT 1
        FROM public.profiles
        WHERE profiles.id = (SELECT auth.uid())
          AND profiles.is_active = TRUE
    )
);

-- Notifications are created only by trusted backend operations.
GRANT SELECT, UPDATE ON public.notifications TO authenticated;
