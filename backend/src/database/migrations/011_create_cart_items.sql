
-- ==========================================
-- Migration 011: Cart Items
-- ==========================================

CREATE TABLE public.cart_items (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),

    cart_id UUID NOT NULL
        REFERENCES public.carts(id) ON DELETE CASCADE,

    product_id UUID NOT NULL
        REFERENCES public.products(id) ON DELETE RESTRICT,

    material_id UUID,

    quantity INTEGER NOT NULL DEFAULT 1,

    customization JSONB NOT NULL DEFAULT '{}'::JSONB,

    price_at_addition_paise BIGINT NOT NULL DEFAULT 0,

    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),

    CONSTRAINT cart_items_quantity_check
        CHECK (quantity > 0),

    CONSTRAINT cart_items_price_check
        CHECK (price_at_addition_paise >= 0),

    CONSTRAINT cart_items_customization_check
        CHECK (jsonb_typeof(customization) = 'object'),

    CONSTRAINT cart_items_product_material_fk
        FOREIGN KEY (product_id, material_id)
        REFERENCES public.product_materials(product_id, material_id)
        ON DELETE RESTRICT
);

-- Indexes
CREATE INDEX idx_cart_items_cart_id
ON public.cart_items(cart_id);

CREATE INDEX idx_cart_items_product_id
ON public.cart_items(product_id);

CREATE INDEX idx_cart_items_material_id
ON public.cart_items(material_id)
WHERE material_id IS NOT NULL;

-- Prevent duplicate product entries without a material
CREATE UNIQUE INDEX idx_cart_items_unique_product
ON public.cart_items(cart_id, product_id)
WHERE material_id IS NULL;

-- Prevent duplicate product/material combinations
CREATE UNIQUE INDEX idx_cart_items_unique_product_material
ON public.cart_items(cart_id, product_id, material_id)
WHERE material_id IS NOT NULL;

-- Enable Row Level Security
ALTER TABLE public.cart_items ENABLE ROW LEVEL SECURITY;

-- Customers can view items in their own carts
CREATE POLICY "Customers can view own cart items"
ON public.cart_items
FOR SELECT
TO authenticated
USING (
    EXISTS (
        SELECT 1
        FROM public.carts
        WHERE carts.id = cart_items.cart_id
          AND carts.user_id = (SELECT auth.uid())
          AND carts.status = 'active'
    )
    AND EXISTS (
        SELECT 1
        FROM public.profiles
        WHERE profiles.id = (SELECT auth.uid())
          AND profiles.role = 'customer'
          AND profiles.is_active = TRUE
    )
);

-- Customers can add items to their own carts
CREATE POLICY "Customers can add own cart items"
ON public.cart_items
FOR INSERT
TO authenticated
WITH CHECK (
    EXISTS (
        SELECT 1
        FROM public.carts
        WHERE carts.id = cart_items.cart_id
          AND carts.user_id = (SELECT auth.uid())
          AND carts.status = 'active'
    )
    AND EXISTS (
        SELECT 1
        FROM public.profiles
        WHERE profiles.id = (SELECT auth.uid())
          AND profiles.role = 'customer'
          AND profiles.is_active = TRUE
    )
);

-- Customers can update items in their own carts
CREATE POLICY "Customers can update own cart items"
ON public.cart_items
FOR UPDATE
TO authenticated
USING (
    EXISTS (
        SELECT 1
        FROM public.carts
        WHERE carts.id = cart_items.cart_id
          AND carts.user_id = (SELECT auth.uid())
          AND carts.status = 'active'
    )
    AND EXISTS (
        SELECT 1
        FROM public.profiles
        WHERE profiles.id = (SELECT auth.uid())
          AND profiles.role = 'customer'
          AND profiles.is_active = TRUE
    )
)
WITH CHECK (
    EXISTS (
        SELECT 1
        FROM public.carts
        WHERE carts.id = cart_items.cart_id
          AND carts.user_id = (SELECT auth.uid())
          AND carts.status = 'active'
    )
    AND EXISTS (
        SELECT 1
        FROM public.profiles
        WHERE profiles.id = (SELECT auth.uid())
          AND profiles.role = 'customer'
          AND profiles.is_active = TRUE
    )
);

-- Customers can remove items from their own carts
CREATE POLICY "Customers can delete own cart items"
ON public.cart_items
FOR DELETE
TO authenticated
USING (
    EXISTS (
        SELECT 1
        FROM public.carts
        WHERE carts.id = cart_items.cart_id
          AND carts.user_id = (SELECT auth.uid())
          AND carts.status = 'active'
    )
    AND EXISTS (
        SELECT 1
        FROM public.profiles
        WHERE profiles.id = (SELECT auth.uid())
          AND profiles.role = 'customer'
          AND profiles.is_active = TRUE
    )
);

-- Grant privileges; RLS controls row access
GRANT SELECT, INSERT, UPDATE, DELETE
ON public.cart_items
TO authenticated;
