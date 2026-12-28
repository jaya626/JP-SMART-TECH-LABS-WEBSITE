-- ==========================================
-- 042: QA HARDENING
--
-- 1. selling_price_paise: the price shoppers see, so the shop sorts and
--    filters by it instead of the price before the sale.
-- 2. confirm_razorpay_payment: a repeated payment message no longer marks
--    a refunded order as paid again.
-- 3. The cost price is no longer readable with the public API key.
-- 4. Customers can only fill in their own part of a custom request (not
--    the quoted price, status or seller notes).
--
-- Safe to run more than once. Changes no existing order, price or stock.
-- ==========================================

BEGIN;

-- 1. SELLING PRICE ---------------------------------------------------------

ALTER TABLE public.products
    ADD COLUMN IF NOT EXISTS selling_price_paise BIGINT
    GENERATED ALWAYS AS (COALESCE(sale_price_paise, base_price_paise)) STORED;

-- 2. REPEATED PAYMENT MESSAGES ---------------------------------------------

CREATE OR REPLACE FUNCTION public.confirm_razorpay_payment(
    p_order_id UUID,
    p_user_id UUID,
    p_razorpay_order_id TEXT,
    p_razorpay_payment_id TEXT,
    p_payment_method TEXT,
    p_metadata JSONB DEFAULT '{}'::JSONB
)
RETURNS TEXT
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
    v_order public.orders%ROWTYPE;
    v_payment_status TEXT;
    v_method TEXT := CASE
        WHEN p_payment_method IN ('card', 'netbanking', 'upi', 'wallet', 'emi', 'paylater') THEN p_payment_method
        ELSE 'other'
    END;
BEGIN
    SELECT * INTO v_order FROM public.orders WHERE id = p_order_id AND user_id = p_user_id FOR UPDATE;
    IF NOT FOUND THEN
        RAISE EXCEPTION 'Order not found.' USING ERRCODE = 'P0001';
    END IF;

    SELECT payment_status::TEXT INTO v_payment_status
    FROM public.payments
    WHERE order_id = p_order_id AND razorpay_order_id = p_razorpay_order_id
    FOR UPDATE;

    IF NOT FOUND THEN
        RAISE EXCEPTION 'This payment does not belong to the order.' USING ERRCODE = 'P0001';
    END IF;

    -- Razorpay repeats messages. Once recorded, a payment is left alone, so
    -- a late repeat cannot undo a refund or empty a newer cart.
    IF v_payment_status IN ('captured', 'partially_refunded', 'refunded') THEN
        RETURN CASE
            WHEN v_order.status = 'cancelled' AND v_payment_status = 'captured' THEN 'cancelled'
            ELSE 'paid'
        END;
    END IF;

    UPDATE public.payments
    SET razorpay_payment_id = p_razorpay_payment_id,
        payment_status = 'captured',
        payment_method = v_method,
        gateway_metadata = COALESCE(p_metadata, '{}'::JSONB),
        paid_at = COALESCE(paid_at, NOW())
    WHERE order_id = p_order_id AND razorpay_order_id = p_razorpay_order_id;

    UPDATE public.orders SET payment_status = 'paid' WHERE id = p_order_id;

    IF v_order.status = 'cancelled' THEN
        RETURN 'cancelled';
    END IF;

    UPDATE public.orders SET status = 'confirmed' WHERE id = p_order_id AND status = 'pending';
    IF FOUND THEN
        INSERT INTO public.order_status_history (order_id, previous_status, new_status, changed_by, notes)
        VALUES (p_order_id, 'pending', 'confirmed', NULL, 'Online payment received');
    END IF;

    DELETE FROM public.cart_items
    WHERE cart_id IN (SELECT id FROM public.carts WHERE user_id = p_user_id);

    RETURN 'paid';
END;
$$;

REVOKE ALL ON FUNCTION public.confirm_razorpay_payment(UUID, UUID, TEXT, TEXT, TEXT, JSONB) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.confirm_razorpay_payment(UUID, UUID, TEXT, TEXT, TEXT, JSONB) TO service_role;

-- 3. COST PRICE ------------------------------------------------------------
-- The API reads cost prices with the service role. A column added to
-- products later must be granted here too if customers' queries need it.

REVOKE SELECT ON public.products FROM anon, authenticated;

DO $$
DECLARE
    v_columns TEXT;
BEGIN
    SELECT STRING_AGG(QUOTE_IDENT(column_name), ', ') INTO v_columns
    FROM information_schema.columns
    WHERE table_schema = 'public' AND table_name = 'products' AND column_name <> 'cost_price_paise';

    EXECUTE 'GRANT SELECT (' || v_columns || ') ON public.products TO anon, authenticated';
END;
$$;

-- 4. CUSTOM REQUESTS -------------------------------------------------------

REVOKE INSERT ON public.service_requests FROM authenticated;
GRANT INSERT (
    id, request_number, user_id, service_id, title, description,
    requirements, attachment_path, estimated_budget_paise
) ON public.service_requests TO authenticated;

COMMIT;
