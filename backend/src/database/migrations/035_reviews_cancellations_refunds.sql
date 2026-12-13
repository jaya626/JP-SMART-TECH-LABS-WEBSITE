-- =====================================================
-- 035: Product reviews (with photos and videos), customer order
--      cancellation, refunds
--
-- Customers and sellers only have SELECT on these tables, so every write
-- goes through a SECURITY DEFINER function that checks the caller's role
-- and the business rules first.
-- =====================================================


-- -----------------------------------------------------
-- 1. Customer cancels their own order
--    Allowed while the order is pending or confirmed (before it is being
--    made). A paid order is cancelled too and comes back with
--    refund_due = true, so the seller refunds it from the order page. The
--    existing order triggers release reserved stock and free the coupon.
-- -----------------------------------------------------

CREATE OR REPLACE FUNCTION public.customer_cancel_order(
    p_order_id UUID,
    p_reason TEXT DEFAULT NULL
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
    v_user UUID := public.checkout_require_customer();
    v_order public.orders%ROWTYPE;
    v_reason TEXT := LEFT(COALESCE(NULLIF(TRIM(p_reason), ''), 'Cancelled by customer'), 500);
BEGIN
    SELECT * INTO v_order
    FROM public.orders
    WHERE id = p_order_id AND user_id = v_user
    FOR UPDATE;

    IF NOT FOUND THEN
        RAISE EXCEPTION 'Order not found.' USING ERRCODE = 'P0001';
    END IF;

    IF v_order.status::TEXT NOT IN ('pending', 'confirmed') THEN
        RAISE EXCEPTION 'This order can no longer be cancelled because it is already %.', v_order.status
            USING ERRCODE = 'P0001';
    END IF;

    IF v_order.payment_status = 'refunded' THEN
        RAISE EXCEPTION 'This order has already been refunded.' USING ERRCODE = 'P0001';
    END IF;

    UPDATE public.orders
    SET status = 'cancelled', cancellation_reason = v_reason, cancelled_at = NOW()
    WHERE id = v_order.id;

    INSERT INTO public.order_status_history (order_id, previous_status, new_status, changed_by, notes)
    VALUES (v_order.id, v_order.status, 'cancelled', v_user, v_reason);

    RETURN jsonb_build_object(
        'id', v_order.id,
        'order_number', v_order.order_number,
        'status', 'cancelled',
        'refund_due', v_order.payment_status IN ('paid', 'partially_refunded'),
        'total_paise', v_order.total_paise
    );
END;
$$;

REVOKE ALL ON FUNCTION public.customer_cancel_order(UUID, TEXT) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.customer_cancel_order(UUID, TEXT) TO authenticated;


-- -----------------------------------------------------
-- 2. Product reviews
-- -----------------------------------------------------

-- Photos and videos attached to a review: [{ "path": "...", "type": "image" | "video" }].
-- Files live in the public review-media bucket under <user id>/<product id>/.
-- The API uploads them after checking the customer may review the product.
ALTER TABLE public.product_reviews
    ADD COLUMN IF NOT EXISTS media JSONB NOT NULL DEFAULT '[]'::JSONB;

DO $$
BEGIN
    IF NOT EXISTS (
        SELECT 1 FROM pg_constraint WHERE conname = 'product_reviews_media_check'
    ) THEN
        ALTER TABLE public.product_reviews
            ADD CONSTRAINT product_reviews_media_check
            CHECK (jsonb_typeof(media) = 'array' AND jsonb_array_length(media) <= 5);
    END IF;
END;
$$;

GRANT SELECT (media) ON public.product_reviews TO anon, authenticated;

INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES (
    'review-media',
    'review-media',
    TRUE,
    26214400, -- 25 MB (videos); the API limits photos to 5 MB
    ARRAY['image/jpeg', 'image/png', 'image/webp', 'video/mp4', 'video/webm', 'video/quicktime']
)
ON CONFLICT (id) DO NOTHING;

-- Delivered order item of this product for this customer, newest first.
CREATE OR REPLACE FUNCTION public.review_delivered_item(p_user_id UUID, p_product_id UUID)
RETURNS UUID
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
    SELECT oi.id
    FROM public.order_items oi
    JOIN public.orders o ON o.id = oi.order_id
    WHERE o.user_id = p_user_id
      AND oi.product_id = p_product_id
      AND o.status::TEXT = 'delivered'
    ORDER BY o.created_at DESC
    LIMIT 1;
$$;

REVOKE ALL ON FUNCTION public.review_delivered_item(UUID, UUID) FROM PUBLIC, anon, authenticated;

-- Submit or edit the caller's review. Only customers who received the
-- product may review it. Every new or edited review waits for the seller.
-- p_media replaces the review's photos and videos (NULL keeps them).
DROP FUNCTION IF EXISTS public.submit_product_review(UUID, INTEGER, TEXT, TEXT);

CREATE OR REPLACE FUNCTION public.submit_product_review(
    p_product_id UUID,
    p_rating INTEGER,
    p_title TEXT,
    p_review TEXT,
    p_media JSONB DEFAULT NULL
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
    v_user UUID := public.checkout_require_customer();
    v_item UUID;
    v_title TEXT := NULLIF(LEFT(TRIM(COALESCE(p_title, '')), 150), '');
    v_text TEXT := TRIM(COALESCE(p_review, ''));
    v_row public.product_reviews%ROWTYPE;
    v_media JSONB := p_media;
    v_entry JSONB;
BEGIN
    IF v_media IS NOT NULL THEN
        IF jsonb_typeof(v_media) <> 'array' OR jsonb_array_length(v_media) > 5 THEN
            RAISE EXCEPTION 'Attach up to 4 photos and 1 video.' USING ERRCODE = 'P0001';
        END IF;

        FOR v_entry IN SELECT * FROM jsonb_array_elements(v_media) LOOP
            IF COALESCE(v_entry->>'type', '') NOT IN ('image', 'video')
               OR COALESCE(v_entry->>'path', '') NOT LIKE v_user::TEXT || '/' || p_product_id::TEXT || '/%'
               OR POSITION('..' IN COALESCE(v_entry->>'path', '')) > 0 THEN
                RAISE EXCEPTION 'A review attachment is not valid.' USING ERRCODE = 'P0001';
            END IF;
        END LOOP;

        IF (SELECT COUNT(*) FROM jsonb_array_elements(v_media) e WHERE e->>'type' = 'video') > 1
           OR (SELECT COUNT(*) FROM jsonb_array_elements(v_media) e WHERE e->>'type' = 'image') > 4 THEN
            RAISE EXCEPTION 'Attach up to 4 photos and 1 video.' USING ERRCODE = 'P0001';
        END IF;
    END IF;

    IF p_rating IS NULL OR p_rating < 1 OR p_rating > 5 THEN
        RAISE EXCEPTION 'Rating must be between 1 and 5.' USING ERRCODE = 'P0001';
    END IF;

    IF LENGTH(v_text) < 10 OR LENGTH(v_text) > 2000 THEN
        RAISE EXCEPTION 'Review must contain 10 to 2000 characters.' USING ERRCODE = 'P0001';
    END IF;

    v_item := public.review_delivered_item(v_user, p_product_id);

    IF v_item IS NULL THEN
        RAISE EXCEPTION 'You can review a product after it has been delivered to you.'
            USING ERRCODE = 'P0001';
    END IF;

    INSERT INTO public.product_reviews AS pr (
        product_id, user_id, order_item_id, rating, title, review, media,
        is_verified_purchase, status
    )
    VALUES (p_product_id, v_user, v_item, p_rating, v_title, v_text,
            COALESCE(v_media, '[]'::JSONB), TRUE, 'pending')
    ON CONFLICT (product_id, user_id) DO UPDATE
    SET rating = EXCLUDED.rating,
        title = EXCLUDED.title,
        review = EXCLUDED.review,
        media = CASE WHEN v_media IS NULL THEN pr.media ELSE EXCLUDED.media END,
        order_item_id = EXCLUDED.order_item_id,
        status = 'pending'
    RETURNING * INTO v_row;

    RETURN jsonb_build_object(
        'id', v_row.id,
        'rating', v_row.rating,
        'title', v_row.title,
        'review', v_row.review,
        'media', v_row.media,
        'status', v_row.status
    );
END;
$$;

REVOKE ALL ON FUNCTION public.submit_product_review(UUID, INTEGER, TEXT, TEXT, JSONB) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.submit_product_review(UUID, INTEGER, TEXT, TEXT, JSONB) TO authenticated;

-- Published reviews of a product with the reviewer's first name only.
CREATE OR REPLACE FUNCTION public.product_reviews_public(
    p_product_id UUID,
    p_limit INTEGER DEFAULT 20,
    p_offset INTEGER DEFAULT 0
)
RETURNS JSONB
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
    SELECT jsonb_build_object(
        'summary', (
            SELECT jsonb_build_object(
                'count', COUNT(*),
                'average', COALESCE(ROUND(AVG(rating)::NUMERIC, 1), 0),
                'distribution', jsonb_build_object(
                    '5', COUNT(*) FILTER (WHERE rating = 5),
                    '4', COUNT(*) FILTER (WHERE rating = 4),
                    '3', COUNT(*) FILTER (WHERE rating = 3),
                    '2', COUNT(*) FILTER (WHERE rating = 2),
                    '1', COUNT(*) FILTER (WHERE rating = 1)
                )
            )
            FROM public.product_reviews
            WHERE product_id = p_product_id AND status = 'approved'
        ),
        'reviews', COALESCE((
            SELECT jsonb_agg(item ORDER BY created DESC)
            FROM (
                SELECT r.created_at AS created,
                       jsonb_build_object(
                           'id', r.id,
                           'rating', r.rating,
                           'title', r.title,
                           'review', r.review,
                           'reviewer', COALESCE(NULLIF(SPLIT_PART(TRIM(p.full_name), ' ', 1), ''), 'Customer'),
                           'verified', r.is_verified_purchase,
                           'seller_response', r.seller_response,
                           'media', r.media,
                           'created_at', r.created_at
                       ) AS item
                FROM public.product_reviews r
                LEFT JOIN public.profiles p ON p.id = r.user_id
                WHERE r.product_id = p_product_id AND r.status = 'approved'
                ORDER BY r.created_at DESC
                LIMIT LEAST(GREATEST(COALESCE(p_limit, 20), 1), 50)
                OFFSET GREATEST(COALESCE(p_offset, 0), 0)
            ) AS review_rows
        ), '[]'::JSONB)
    );
$$;

REVOKE ALL ON FUNCTION public.product_reviews_public(UUID, INTEGER, INTEGER) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.product_reviews_public(UUID, INTEGER, INTEGER) TO anon, authenticated;

-- Whether the caller may review this product, and their existing review.
CREATE OR REPLACE FUNCTION public.my_product_review(p_product_id UUID)
RETURNS JSONB
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
    v_user UUID := public.checkout_require_customer();
    v_review JSONB;
BEGIN
    SELECT jsonb_build_object(
        'id', id, 'rating', rating, 'title', title, 'review', review,
        'media', media, 'status', status
    )
    INTO v_review
    FROM public.product_reviews
    WHERE product_id = p_product_id AND user_id = v_user;

    RETURN jsonb_build_object(
        'can_review', public.review_delivered_item(v_user, p_product_id) IS NOT NULL,
        'review', v_review
    );
END;
$$;

REVOKE ALL ON FUNCTION public.my_product_review(UUID) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.my_product_review(UUID) TO authenticated;


-- -----------------------------------------------------
-- 3. Refunds (seller)
--    The backend asks Razorpay for the refund first, then records the
--    result here. Over-refunding is blocked.
-- -----------------------------------------------------

CREATE OR REPLACE FUNCTION public.seller_record_refund(
    p_order_id UUID,
    p_amount_paise BIGINT,
    p_reason TEXT,
    p_razorpay_refund_id TEXT,
    p_refund_status TEXT,
    p_gateway_metadata JSONB DEFAULT '{}'::JSONB
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
    v_user UUID := auth.uid();
    v_payment public.payments%ROWTYPE;
    v_refunded BIGINT;
    v_total_refunded BIGINT;
    v_refund_id UUID;
    v_new_status TEXT;
BEGIN
    IF v_user IS NULL OR NOT EXISTS (
        SELECT 1 FROM public.profiles
        WHERE id = v_user AND role::TEXT IN ('seller', 'admin') AND is_active
    ) THEN
        RAISE EXCEPTION 'Only sellers can record refunds.' USING ERRCODE = 'P0001';
    END IF;

    IF p_refund_status NOT IN ('processing', 'processed') THEN
        RAISE EXCEPTION 'Invalid refund status.' USING ERRCODE = 'P0001';
    END IF;

    SELECT * INTO v_payment
    FROM public.payments
    WHERE order_id = p_order_id AND payment_status IN ('captured', 'partially_refunded')
    ORDER BY paid_at DESC NULLS LAST
    LIMIT 1
    FOR UPDATE;

    IF NOT FOUND THEN
        RAISE EXCEPTION 'This order has no captured online payment to refund.' USING ERRCODE = 'P0001';
    END IF;

    SELECT COALESCE(SUM(amount_paise), 0) INTO v_refunded
    FROM public.refunds
    WHERE payment_id = v_payment.id AND refund_status IN ('processing', 'processed');

    IF p_amount_paise <= 0 OR v_refunded + p_amount_paise > v_payment.amount_paise THEN
        RAISE EXCEPTION 'Refund amount is more than the amount left to refund.' USING ERRCODE = 'P0001';
    END IF;

    INSERT INTO public.refunds (
        payment_id, razorpay_refund_id, amount_paise, refund_status, refund_reason,
        requested_by, gateway_metadata, processed_at
    )
    VALUES (
        v_payment.id, p_razorpay_refund_id, p_amount_paise, p_refund_status,
        NULLIF(LEFT(TRIM(COALESCE(p_reason, '')), 500), ''), v_user,
        COALESCE(p_gateway_metadata, '{}'::JSONB),
        CASE WHEN p_refund_status = 'processed' THEN NOW() END
    )
    RETURNING id INTO v_refund_id;

    v_total_refunded := v_refunded + p_amount_paise;
    v_new_status := CASE
        WHEN v_total_refunded >= v_payment.amount_paise THEN 'refunded'
        ELSE 'partially_refunded'
    END;

    UPDATE public.payments SET payment_status = v_new_status WHERE id = v_payment.id;
    UPDATE public.orders SET payment_status = v_new_status WHERE id = p_order_id;

    RETURN jsonb_build_object(
        'refund_id', v_refund_id,
        'payment_status', v_new_status,
        'refunded_paise', v_total_refunded,
        'remaining_paise', v_payment.amount_paise - v_total_refunded
    );
END;
$$;

REVOKE ALL ON FUNCTION public.seller_record_refund(UUID, BIGINT, TEXT, TEXT, TEXT, JSONB) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.seller_record_refund(UUID, BIGINT, TEXT, TEXT, TEXT, JSONB) TO authenticated;
