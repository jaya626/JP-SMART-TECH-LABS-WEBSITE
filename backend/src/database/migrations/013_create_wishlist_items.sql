
-- ==========================================
-- Migration 013: Wishlist Items
-- ==========================================

CREATE TABLE public.wishlist_items (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),

    wishlist_id UUID NOT NULL
        REFERENCES public.wishlists(id) ON DELETE CASCADE,

    product_id UUID NOT NULL
        REFERENCES public.products(id) ON DELETE RESTRICT,

    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),

    -- Prevent duplicate products in the same wishlist
    CONSTRAINT wishlist_items_unique_product
        UNIQUE (wishlist_id, product_id)
);

-- Index for product-based lookups
CREATE INDEX idx_wishlist_items_product_id
ON public.wishlist_items(product_id);

-- Enable Row Level Security
ALTER TABLE public.wishlist_items ENABLE ROW LEVEL SECURITY;

-- Customers can view their own wishlist items
CREATE POLICY "Customers can view own wishlist items"
ON public.wishlist_items
FOR SELECT
TO authenticated
USING (
    EXISTS (
        SELECT 1
        FROM public.wishlists
        WHERE wishlists.id = wishlist_items.wishlist_id
          AND wishlists.user_id = (SELECT auth.uid())
    )
    AND EXISTS (
        SELECT 1
        FROM public.profiles
        WHERE profiles.id = (SELECT auth.uid())
          AND profiles.role = 'customer'
          AND profiles.is_active = TRUE
    )
);

-- Customers can add items to their own wishlists
CREATE POLICY "Customers can add own wishlist items"
ON public.wishlist_items
FOR INSERT
TO authenticated
WITH CHECK (
    EXISTS (
        SELECT 1
        FROM public.wishlists
        WHERE wishlists.id = wishlist_items.wishlist_id
          AND wishlists.user_id = (SELECT auth.uid())
    )
    AND EXISTS (
        SELECT 1
        FROM public.profiles
        WHERE profiles.id = (SELECT auth.uid())
          AND profiles.role = 'customer'
          AND profiles.is_active = TRUE
    )
);

-- Customers can remove items from their own wishlists
CREATE POLICY "Customers can delete own wishlist items"
ON public.wishlist_items
FOR DELETE
TO authenticated
USING (
    EXISTS (
        SELECT 1
        FROM public.wishlists
        WHERE wishlists.id = wishlist_items.wishlist_id
          AND wishlists.user_id = (SELECT auth.uid())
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
GRANT SELECT, INSERT, DELETE
ON public.wishlist_items
TO authenticated;
