
-- ==========================================
-- Migration 010: Shopping Carts
-- ==========================================

CREATE TABLE public.carts (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),

    user_id UUID NOT NULL UNIQUE
        REFERENCES public.profiles(id) ON DELETE CASCADE,

    status VARCHAR(20) NOT NULL DEFAULT 'active',

    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),

    CONSTRAINT carts_status_check
        CHECK (status IN ('active', 'converted', 'abandoned'))
);

-- Index for cart status queries
CREATE INDEX idx_carts_status
ON public.carts(status);

-- Enable Row Level Security
ALTER TABLE public.carts ENABLE ROW LEVEL SECURITY;

-- Customers can view their own carts
CREATE POLICY "Customers can view own carts"
ON public.carts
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

-- Customers can create their own carts
CREATE POLICY "Customers can create own carts"
ON public.carts
FOR INSERT
TO authenticated
WITH CHECK (
    user_id = (SELECT auth.uid())
    AND EXISTS (
        SELECT 1
        FROM public.profiles
        WHERE profiles.id = (SELECT auth.uid())
          AND profiles.role = 'customer'
          AND profiles.is_active = TRUE
    )
);

-- Customers can update their own carts
CREATE POLICY "Customers can update own carts"
ON public.carts
FOR UPDATE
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
)
WITH CHECK (
    user_id = (SELECT auth.uid())
    AND EXISTS (
        SELECT 1
        FROM public.profiles
        WHERE profiles.id = (SELECT auth.uid())
          AND profiles.role = 'customer'
          AND profiles.is_active = TRUE
    )
);

-- Customers can delete their own carts
CREATE POLICY "Customers can delete own carts"
ON public.carts
FOR DELETE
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

-- Grant authenticated users required privileges
GRANT SELECT, INSERT, UPDATE, DELETE
ON public.carts
TO authenticated;
