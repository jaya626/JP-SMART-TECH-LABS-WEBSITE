
-- ==========================================
-- Migration 015: Order Items
-- ==========================================

CREATE TABLE public.order_items (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),

    order_id UUID NOT NULL
        REFERENCES public.orders(id) ON DELETE RESTRICT,

    product_id UUID
        REFERENCES public.products(id) ON DELETE SET NULL,

    material_id UUID
        REFERENCES public.materials(id) ON DELETE SET NULL,

    -- Product snapshots
    product_name VARCHAR(200) NOT NULL,
    product_sku VARCHAR(100),
    material_name VARCHAR(100),

    -- Purchase details
    quantity INTEGER NOT NULL,

    unit_price_paise BIGINT NOT NULL,
    tax_paise BIGINT NOT NULL DEFAULT 0,
    line_total_paise BIGINT NOT NULL,

    -- Customization snapshot
    customization JSONB NOT NULL DEFAULT '{}'::JSONB,

    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),

    CONSTRAINT order_items_quantity_check
        CHECK (quantity > 0),

    CONSTRAINT order_items_unit_price_check
        CHECK (unit_price_paise >= 0),

    CONSTRAINT order_items_tax_check
        CHECK (tax_paise >= 0),

    CONSTRAINT order_items_line_total_check
        CHECK (
            line_total_paise =
            (quantity * unit_price_paise) + tax_paise
        ),

    CONSTRAINT order_items_customization_check
        CHECK (jsonb_typeof(customization) = 'object')
);

-- ==========================================
-- Indexes
-- ==========================================

CREATE INDEX idx_order_items_order_id
ON public.order_items(order_id);

CREATE INDEX idx_order_items_product_id
ON public.order_items(product_id);

CREATE INDEX idx_order_items_material_id
ON public.order_items(material_id)
WHERE material_id IS NOT NULL;

-- ==========================================
-- Row Level Security
-- ==========================================

ALTER TABLE public.order_items ENABLE ROW LEVEL SECURITY;

-- Customers can view items belonging to their own orders
CREATE POLICY "Customers can view own order items"
ON public.order_items
FOR SELECT
TO authenticated
USING (
    EXISTS (
        SELECT 1
        FROM public.orders
        WHERE orders.id = order_items.order_id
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

-- Active sellers and admins can view all order items
CREATE POLICY "Staff can view all order items"
ON public.order_items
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

-- Order items are created and modified only through trusted backend operations.
GRANT SELECT ON public.order_items TO authenticated;
