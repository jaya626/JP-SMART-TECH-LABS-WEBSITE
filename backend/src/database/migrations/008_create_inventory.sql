
-- ==========================================
-- Migration 008: Inventory Management
-- ==========================================

CREATE TABLE public.inventory (
    product_id UUID PRIMARY KEY
        REFERENCES public.products(id) ON DELETE CASCADE,

    quantity_on_hand INTEGER NOT NULL DEFAULT 0,
    quantity_reserved INTEGER NOT NULL DEFAULT 0,
    low_stock_threshold INTEGER NOT NULL DEFAULT 5,

    track_inventory BOOLEAN NOT NULL DEFAULT TRUE,

    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),

    CONSTRAINT inventory_quantity_on_hand_check
        CHECK (quantity_on_hand >= 0),

    CONSTRAINT inventory_quantity_reserved_check
        CHECK (quantity_reserved >= 0),

    CONSTRAINT inventory_low_stock_threshold_check
        CHECK (low_stock_threshold >= 0),

    CONSTRAINT inventory_reserved_limit_check
        CHECK (quantity_reserved <= quantity_on_hand)
);

-- Index for low-stock monitoring
CREATE INDEX idx_inventory_low_stock
ON public.inventory (quantity_on_hand, low_stock_threshold)
WHERE track_inventory = TRUE;

-- Enable Row Level Security
ALTER TABLE public.inventory ENABLE ROW LEVEL SECURITY;

-- Staff can view inventory
CREATE POLICY "Staff can view inventory"
ON public.inventory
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

-- Staff can create inventory records
CREATE POLICY "Staff can create inventory"
ON public.inventory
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

-- Staff can update inventory
CREATE POLICY "Staff can update inventory"
ON public.inventory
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

-- Only admins can delete inventory records
CREATE POLICY "Admins can delete inventory"
ON public.inventory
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

-- Grant database privileges; RLS still controls row access
GRANT SELECT, INSERT, UPDATE, DELETE
ON public.inventory
TO authenticated;
