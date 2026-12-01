
-- ==========================================
-- Migration 009: Inventory Movements
-- ==========================================

CREATE TYPE public.inventory_movement_type AS ENUM (
    'stock_received',
    'stock_reserved',
    'stock_released',
    'stock_sold',
    'stock_adjusted',
    'stock_returned'
);

CREATE TABLE public.inventory_movements (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),

    product_id UUID NOT NULL
        REFERENCES public.products(id) ON DELETE RESTRICT,

    movement_type public.inventory_movement_type NOT NULL,

    quantity INTEGER NOT NULL
        CHECK (quantity > 0),

    reference_id UUID,

    reason TEXT,

    performed_by UUID
        REFERENCES public.profiles(id) ON DELETE SET NULL,

    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Indexes
CREATE INDEX idx_inventory_movements_product_id
ON public.inventory_movements(product_id);

CREATE INDEX idx_inventory_movements_created_at
ON public.inventory_movements(created_at DESC);

CREATE INDEX idx_inventory_movements_type
ON public.inventory_movements(movement_type);

-- Enable Row Level Security
ALTER TABLE public.inventory_movements ENABLE ROW LEVEL SECURITY;

-- Staff can view inventory movement history
CREATE POLICY "Staff can view inventory movements"
ON public.inventory_movements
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

-- Staff can insert inventory movement records
CREATE POLICY "Staff can create inventory movements"
ON public.inventory_movements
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
    AND performed_by = (SELECT auth.uid())
);

-- Grant privileges
GRANT SELECT, INSERT
ON public.inventory_movements
TO authenticated;
