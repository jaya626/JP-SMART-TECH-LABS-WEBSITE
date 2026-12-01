
-- ==========================================
-- Migration 014: Orders
-- ==========================================

-- Order lifecycle
CREATE TYPE public.order_status AS ENUM (
    'pending',
    'confirmed',
    'processing',
    'shipped',
    'delivered',
    'cancelled'
);

-- Orders table
CREATE TABLE public.orders (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),

    order_number VARCHAR(30) NOT NULL UNIQUE,

    user_id UUID NOT NULL
        REFERENCES public.profiles(id) ON DELETE RESTRICT,

    status public.order_status NOT NULL DEFAULT 'pending',

    payment_status VARCHAR(25) NOT NULL DEFAULT 'pending',

    -- All monetary values are stored in paise
    currency CHAR(3) NOT NULL DEFAULT 'INR',

    subtotal_paise BIGINT NOT NULL DEFAULT 0,
    tax_paise BIGINT NOT NULL DEFAULT 0,
    shipping_paise BIGINT NOT NULL DEFAULT 0,
    discount_paise BIGINT NOT NULL DEFAULT 0,
    total_paise BIGINT NOT NULL DEFAULT 0,

    -- Snapshot of delivery address at order placement
    shipping_address JSONB NOT NULL,

    customer_notes TEXT,

    cancellation_reason TEXT,
    cancelled_at TIMESTAMPTZ,

    placed_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),

    -- Validation constraints
    CONSTRAINT orders_payment_status_check
        CHECK (
            payment_status IN (
                'pending',
                'paid',
                'failed',
                'partially_refunded',
                'refunded'
            )
        ),

    CONSTRAINT orders_currency_check
        CHECK (currency = 'INR'),

    CONSTRAINT orders_amounts_nonnegative_check
        CHECK (
            subtotal_paise >= 0
            AND tax_paise >= 0
            AND shipping_paise >= 0
            AND discount_paise >= 0
            AND total_paise >= 0
        ),

    CONSTRAINT orders_discount_limit_check
        CHECK (discount_paise <= subtotal_paise),

    CONSTRAINT orders_total_check
        CHECK (
            total_paise =
            subtotal_paise + tax_paise + shipping_paise - discount_paise
        ),

    CONSTRAINT orders_shipping_address_check
        CHECK (jsonb_typeof(shipping_address) = 'object')
);

-- ==========================================
-- Indexes
-- ==========================================

CREATE INDEX idx_orders_user_id
ON public.orders(user_id);

CREATE INDEX idx_orders_created_at
ON public.orders(created_at DESC);

CREATE INDEX idx_orders_status
ON public.orders(status);

CREATE INDEX idx_orders_payment_status
ON public.orders(payment_status);

-- ==========================================
-- Row Level Security
-- ==========================================

ALTER TABLE public.orders ENABLE ROW LEVEL SECURITY;

-- Customers can view only their own orders
CREATE POLICY "Customers can view own orders"
ON public.orders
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

-- Active sellers and admins can view orders
CREATE POLICY "Staff can view all orders"
ON public.orders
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

-- Only trusted backend operations can create or modify orders.
-- Do not grant direct INSERT, UPDATE or DELETE to customers.

GRANT SELECT ON public.orders TO authenticated;
