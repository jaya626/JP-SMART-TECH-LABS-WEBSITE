
-- ==========================================
-- Migration 017: Payments
-- ==========================================

CREATE TABLE public.payments (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),

    order_id UUID NOT NULL
        REFERENCES public.orders(id) ON DELETE RESTRICT,

    payment_provider VARCHAR(30) NOT NULL DEFAULT 'razorpay',

    razorpay_order_id VARCHAR(100) NOT NULL UNIQUE,

    razorpay_payment_id VARCHAR(100) UNIQUE,

    amount_paise BIGINT NOT NULL,

    currency CHAR(3) NOT NULL DEFAULT 'INR',

    payment_status VARCHAR(30) NOT NULL DEFAULT 'created',

    payment_method VARCHAR(30),

    idempotency_key UUID NOT NULL UNIQUE DEFAULT gen_random_uuid(),

    gateway_metadata JSONB NOT NULL DEFAULT '{}'::JSONB,

    failure_reason TEXT,

    paid_at TIMESTAMPTZ,

    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),

    CONSTRAINT payments_provider_check
        CHECK (payment_provider = 'razorpay'),

    CONSTRAINT payments_amount_check
        CHECK (amount_paise > 0),

    CONSTRAINT payments_currency_check
        CHECK (currency = 'INR'),

    CONSTRAINT payments_status_check
        CHECK (
            payment_status IN (
                'created',
                'authorized',
                'captured',
                'failed',
                'refunded',
                'partially_refunded'
            )
        ),

    CONSTRAINT payments_method_check
        CHECK (
            payment_method IS NULL
            OR payment_method IN (
                'card',
                'netbanking',
                'upi',
                'wallet',
                'emi',
                'paylater',
                'other'
            )
        ),

    CONSTRAINT payments_metadata_check
        CHECK (jsonb_typeof(gateway_metadata) = 'object')
);

-- ==========================================
-- Indexes
-- ==========================================

CREATE INDEX idx_payments_order_id
ON public.payments(order_id);

CREATE INDEX idx_payments_status
ON public.payments(payment_status);

CREATE INDEX idx_payments_created_at
ON public.payments(created_at DESC);

-- ==========================================
-- Row Level Security
-- ==========================================

ALTER TABLE public.payments ENABLE ROW LEVEL SECURITY;

-- Customers can view payments belonging to their own orders
CREATE POLICY "Customers can view own payments"
ON public.payments
FOR SELECT
TO authenticated
USING (
    EXISTS (
        SELECT 1
        FROM public.orders
        WHERE orders.id = payments.order_id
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

-- Active sellers and admins can view payment records
CREATE POLICY "Staff can view all payments"
ON public.payments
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

-- Payment creation and updates are restricted to trusted backend operations.
GRANT SELECT ON public.payments TO authenticated;
