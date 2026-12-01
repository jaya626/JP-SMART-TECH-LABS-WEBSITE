
-- ==========================================
-- Migration 016: Order Status History
-- ==========================================

CREATE TABLE public.order_status_history (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),

    order_id UUID NOT NULL
        REFERENCES public.orders(id) ON DELETE RESTRICT,

    previous_status public.order_status,

    new_status public.order_status NOT NULL,

    changed_by UUID
        REFERENCES public.profiles(id) ON DELETE SET NULL,

    notes TEXT,

    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),

    CONSTRAINT order_status_history_transition_check
        CHECK (
            previous_status IS NULL
            OR previous_status <> new_status
        )
);

-- ==========================================
-- Indexes
-- ==========================================

CREATE INDEX idx_order_status_history_order_id
ON public.order_status_history(order_id);

CREATE INDEX idx_order_status_history_created_at
ON public.order_status_history(created_at DESC);

-- ==========================================
-- Row Level Security
-- ==========================================

ALTER TABLE public.order_status_history ENABLE ROW LEVEL SECURITY;

-- Customers can view status history for their own orders
CREATE POLICY "Customers can view own order status history"
ON public.order_status_history
FOR SELECT
TO authenticated
USING (
    EXISTS (
        SELECT 1
        FROM public.orders
        WHERE orders.id = order_status_history.order_id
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

-- Active sellers and admins can view all order status history
CREATE POLICY "Staff can view all order status history"
ON public.order_status_history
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

-- Status history is append-only.
-- Trusted backend operations will insert new records.
GRANT SELECT ON public.order_status_history TO authenticated;
