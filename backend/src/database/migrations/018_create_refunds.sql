
-- ==========================================
-- Migration 018: Refunds
-- ==========================================

CREATE TABLE public.refunds (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),

    payment_id UUID NOT NULL
        REFERENCES public.payments(id) ON DELETE RESTRICT,

    razorpay_refund_id VARCHAR(100) UNIQUE,

    amount_paise BIGINT NOT NULL,

    currency CHAR(3) NOT NULL DEFAULT 'INR',

    refund_status VARCHAR(20) NOT NULL DEFAULT 'requested',

    refund_reason TEXT,

    requested_by UUID
        REFERENCES public.profiles(id) ON DELETE SET NULL,

    idempotency_key UUID NOT NULL UNIQUE DEFAULT gen_random_uuid(),

    gateway_metadata JSONB NOT NULL DEFAULT '{}'::JSONB,

    failure_reason TEXT,

    requested_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    processed_at TIMESTAMPTZ,

    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),

    CONSTRAINT refunds_amount_check
        CHECK (amount_paise > 0),

    CONSTRAINT refunds_currency_check
        CHECK (currency = 'INR'),

    CONSTRAINT refunds_status_check
        CHECK (
            refund_status IN (
                'requested',
                'processing',
                'processed',
                'failed',
                'cancelled'
            )
        ),

    CONSTRAINT refunds_metadata_check
        CHECK (jsonb_typeof(gateway_metadata) = 'object')
);

-- ==========================================
-- Indexes
-- ==========================================

CREATE INDEX idx_refunds_payment_id
ON public.refunds(payment_id);

CREATE INDEX idx_refunds_status
ON public.refunds(refund_status);

CREATE INDEX idx_refunds_created_at
ON public.refunds(created_at DESC);

-- ==========================================
-- Row Level Security
-- ==========================================

ALTER TABLE public.refunds ENABLE ROW LEVEL SECURITY;

-- Customers can view refunds for their own orders
CREATE POLICY "Customers can view own refunds"
ON public.refunds
FOR SELECT
TO authenticated
USING (
    EXISTS (
        SELECT 1
        FROM public.payments
        JOIN public.orders
          ON orders.id = payments.order_id
        WHERE payments.id = refunds.payment_id
          AND orders.user_id = (SELECT auth.uid())
    )
    AND EXISTS (
        SELECT 1
        FROM public.profiles
        WHERE profiles.id = (SELECT auth.uid())
          AND profiles.role = 'customer'
          AND profiles.is_active = TRUE
    )
);

-- Active sellers and admins can view refunds
CREATE POLICY "Staff can view all refunds"
ON public.refunds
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

-- Refund creation and updates are restricted to trusted backend operations.
GRANT SELECT ON public.refunds TO authenticated;
