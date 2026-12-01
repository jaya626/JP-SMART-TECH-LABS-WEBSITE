-- Migration 027: Create Product Reviews

CREATE TABLE public.product_reviews (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),

    product_id UUID NOT NULL
        REFERENCES public.products(id) ON DELETE RESTRICT,

    user_id UUID NOT NULL
        REFERENCES public.profiles(id) ON DELETE RESTRICT,

    order_item_id UUID
        REFERENCES public.order_items(id) ON DELETE SET NULL,

    rating SMALLINT NOT NULL
        CHECK (rating BETWEEN 1 AND 5),

    title VARCHAR(150),
    review TEXT NOT NULL,

    is_verified_purchase BOOLEAN NOT NULL DEFAULT FALSE,

    status VARCHAR(20) NOT NULL DEFAULT 'pending'
        CHECK (status IN ('pending', 'approved', 'rejected')),

    seller_response TEXT,
    seller_responded_at TIMESTAMPTZ,

    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),

    CONSTRAINT product_reviews_review_not_empty
        CHECK (length(trim(review)) > 0),

    CONSTRAINT product_reviews_unique_user_product
        UNIQUE (product_id, user_id),

    CONSTRAINT product_reviews_seller_response_consistency
        CHECK (
            (seller_response IS NULL AND seller_responded_at IS NULL)
            OR
            (seller_response IS NOT NULL AND seller_responded_at IS NOT NULL)
        )
);

-- Indexes
CREATE INDEX idx_product_reviews_product_id
    ON public.product_reviews(product_id);

CREATE INDEX idx_product_reviews_user_id
    ON public.product_reviews(user_id);

CREATE INDEX idx_product_reviews_approved
    ON public.product_reviews(product_id, created_at DESC)
    WHERE status = 'approved';

CREATE INDEX idx_product_reviews_status
    ON public.product_reviews(status);

-- Enable Row Level Security
ALTER TABLE public.product_reviews ENABLE ROW LEVEL SECURITY;

-- Customers can view approved reviews
CREATE POLICY "Anyone can view approved product reviews"
ON public.product_reviews
FOR SELECT
TO anon, authenticated
USING (status = 'approved');

-- Customers can view their own reviews, including pending/rejected
CREATE POLICY "Customers can view their own reviews"
ON public.product_reviews
FOR SELECT
TO authenticated
USING (
    user_id = (SELECT auth.uid())
);

-- Customers can submit reviews for themselves
CREATE POLICY "Customers can create their own reviews"
ON public.product_reviews
FOR INSERT
TO authenticated
WITH CHECK (
    user_id = (SELECT auth.uid())
    AND status = 'pending'
    AND is_verified_purchase = FALSE
    AND seller_response IS NULL
    AND seller_responded_at IS NULL
);

-- Customers can update their own pending reviews
CREATE POLICY "Customers can update their own pending reviews"
ON public.product_reviews
FOR UPDATE
TO authenticated
USING (
    user_id = (SELECT auth.uid())
    AND status = 'pending'
)
WITH CHECK (
    user_id = (SELECT auth.uid())
    AND status = 'pending'
    AND is_verified_purchase = FALSE
    AND seller_response IS NULL
    AND seller_responded_at IS NULL
);

-- Staff can view all reviews
CREATE POLICY "Staff can view all product reviews"
ON public.product_reviews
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

-- Staff can moderate reviews and respond
CREATE POLICY "Staff can moderate product reviews"
ON public.product_reviews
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

-- Admins can delete reviews
CREATE POLICY "Admins can delete product reviews"
ON public.product_reviews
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

-- Table permissions
GRANT SELECT ON public.product_reviews TO anon, authenticated;
GRANT INSERT, UPDATE, DELETE ON public.product_reviews TO authenticated;