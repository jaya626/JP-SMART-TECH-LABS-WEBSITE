-- =====================================================
-- Migration: 034_checkout
-- Purpose: Checkout and order placement.
--
-- Customers have no direct write access to orders. Every checkout step
-- runs inside the SECURITY DEFINER functions below, which price the
-- cart on the server (customers cannot send their own prices), apply
-- coupons and delivery charges, reserve stock and create the order in
-- one transaction.
--
--   checkout_quote          customer  prices the cart for an address/coupon
--   place_order             customer  creates the order from the cart
--   cancel_unpaid_order     customer  cancels an online order whose payment was not completed
--   attach_razorpay_order   backend   records the Razorpay order for a payment
--   confirm_razorpay_payment backend  marks the order paid after the signature is verified
--
-- Stock: placing an order reserves stock; shipping turns the reservation
-- into a sale; cancelling releases it (trigger on orders).
-- Cash on Delivery orders become paid when they are marked delivered.
-- Safe to run more than once.
-- =====================================================


-- -----------------------------------------------------
-- 1. How the customer pays
-- -----------------------------------------------------

ALTER TABLE public.orders
    ADD COLUMN IF NOT EXISTS payment_method VARCHAR(20) NOT NULL DEFAULT 'online';

ALTER TABLE public.orders DROP CONSTRAINT IF EXISTS orders_payment_method_check;
ALTER TABLE public.orders
    ADD CONSTRAINT orders_payment_method_check CHECK (payment_method IN ('online', 'cod'));


-- -----------------------------------------------------
-- 2. Pricing (internal: not callable by clients)
-- -----------------------------------------------------

CREATE OR REPLACE FUNCTION public.checkout_calculate(
    p_user_id UUID,
    p_postal_code TEXT,
    p_city TEXT,
    p_state TEXT,
    p_coupon_code TEXT
)
RETURNS JSONB
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
    v_items JSONB := '[]'::JSONB;
    v_problems JSONB := '[]'::JSONB;
    v_subtotal BIGINT := 0;
    v_discount BIGINT := 0;
    v_shipping BIGINT := 0;
    v_unit BIGINT;
    v_coupon public.coupons%ROWTYPE;
    v_coupon_json JSONB := NULL;
    v_coupon_error TEXT := NULL;
    v_code TEXT := UPPER(TRIM(COALESCE(p_coupon_code, '')));
    v_pin TEXT := REGEXP_REPLACE(COALESCE(p_postal_code, ''), '\s', '', 'g');
    v_zone public.delivery_zones%ROWTYPE;
    v_zone_json JSONB := NULL;
    v_deliverable BOOLEAN := TRUE;
    v_zone_cod BOOLEAN := TRUE;
    v_used INTEGER;
    v_methods JSONB;
    v_cod_enabled BOOLEAN := FALSE;
    v_online_enabled BOOLEAN := TRUE;
    v_accept_orders BOOLEAN := TRUE;
    r RECORD;
BEGIN
    -- Cart lines, priced from the catalogue.
    FOR r IN
        SELECT
            ci.id AS cart_item_id,
            ci.product_id,
            ci.material_id,
            ci.quantity,
            ci.customization,
            p.name AS product_name,
            p.sku AS product_sku,
            p.status AS product_status,
            COALESCE(p.sale_price_paise, p.base_price_paise) AS base_price,
            pm.additional_price_paise,
            pm.is_active AS product_material_active,
            m.name AS material_name,
            m.is_active AS material_active
        FROM public.carts c
        JOIN public.cart_items ci ON ci.cart_id = c.id
        JOIN public.products p ON p.id = ci.product_id
        LEFT JOIN public.product_materials pm
            ON pm.product_id = ci.product_id AND pm.material_id = ci.material_id
        LEFT JOIN public.materials m ON m.id = ci.material_id
        WHERE c.user_id = p_user_id
        ORDER BY ci.created_at, ci.id
    LOOP
        IF r.product_status::TEXT <> 'active' THEN
            v_problems := v_problems || TO_JSONB(r.product_name || ' is no longer available. Remove it from your cart.');
            CONTINUE;
        END IF;

        IF r.material_id IS NOT NULL
           AND (r.product_material_active IS NOT TRUE OR r.material_active IS NOT TRUE) THEN
            v_problems := v_problems || TO_JSONB('The material chosen for ' || r.product_name || ' is no longer available.');
            CONTINUE;
        END IF;

        v_unit := r.base_price + COALESCE(r.additional_price_paise, 0);
        v_subtotal := v_subtotal + v_unit * r.quantity;

        v_items := v_items || JSONB_BUILD_OBJECT(
            'cart_item_id', r.cart_item_id,
            'product_id', r.product_id,
            'material_id', r.material_id,
            'product_name', r.product_name,
            'product_sku', r.product_sku,
            'material_name', r.material_name,
            'quantity', r.quantity,
            'unit_price_paise', v_unit,
            'line_total_paise', v_unit * r.quantity,
            'customization', COALESCE(r.customization, '{}'::JSONB)
        );
    END LOOP;

    -- Stock, summed per product (a product can be in the cart in two materials).
    FOR r IN
        SELECT p.name, SUM(ci.quantity) AS wanted,
               GREATEST(i.quantity_on_hand - i.quantity_reserved, 0) AS available
        FROM public.carts c
        JOIN public.cart_items ci ON ci.cart_id = c.id
        JOIN public.products p ON p.id = ci.product_id
        JOIN public.inventory i ON i.product_id = ci.product_id AND i.track_inventory
        WHERE c.user_id = p_user_id AND p.status::TEXT = 'active'
        GROUP BY p.id, p.name, i.quantity_on_hand, i.quantity_reserved
    LOOP
        IF r.wanted > r.available THEN
            v_problems := v_problems || TO_JSONB(
                CASE WHEN r.available = 0
                    THEN r.name || ' is out of stock.'
                    ELSE 'Only ' || r.available || ' of ' || r.name || ' left in stock.'
                END
            );
        END IF;
    END LOOP;

    -- Coupon.
    IF v_code <> '' THEN
        SELECT * INTO v_coupon FROM public.coupons WHERE code = v_code;

        IF NOT FOUND OR NOT v_coupon.is_active THEN
            v_coupon_error := 'This coupon code is not valid.';
        ELSIF v_coupon.starts_at > NOW() THEN
            v_coupon_error := 'This coupon is not active yet.';
        ELSIF v_coupon.expires_at IS NOT NULL AND v_coupon.expires_at <= NOW() THEN
            v_coupon_error := 'This coupon has expired.';
        ELSIF v_coupon.max_uses IS NOT NULL AND v_coupon.usage_count >= v_coupon.max_uses THEN
            v_coupon_error := 'This coupon has reached its usage limit.';
        ELSIF v_subtotal < v_coupon.min_order_paise THEN
            v_coupon_error := 'Add items worth ₹' || TO_CHAR(v_coupon.min_order_paise / 100.0, 'FM999999990.00')
                || ' or more to use this coupon.';
        ELSE
            SELECT COUNT(*) INTO v_used
            FROM public.coupon_usage cu
            JOIN public.orders o ON o.id = cu.order_id
            WHERE cu.coupon_id = v_coupon.id AND cu.user_id = p_user_id AND o.status::TEXT <> 'cancelled';

            IF v_used >= v_coupon.max_uses_per_user THEN
                v_coupon_error := 'You have already used this coupon.';
            ELSE
                IF v_coupon.discount_type = 'percentage' THEN
                    -- discount_value is in basis points (1000 = 10%).
                    v_discount := FLOOR(v_subtotal * v_coupon.discount_value / 10000.0);
                    IF v_coupon.max_discount_paise IS NOT NULL THEN
                        v_discount := LEAST(v_discount, v_coupon.max_discount_paise);
                    END IF;
                ELSE
                    v_discount := LEAST(v_coupon.discount_value, v_subtotal);
                END IF;

                IF v_discount <= 0 THEN
                    v_discount := 0;
                    v_coupon_error := 'This coupon does not apply to your cart.';
                ELSE
                    v_coupon_json := JSONB_BUILD_OBJECT(
                        'id', v_coupon.id,
                        'code', v_coupon.code,
                        'description', v_coupon.description,
                        'discount_type', v_coupon.discount_type,
                        'discount_value', v_coupon.discount_value
                    );
                END IF;
            END IF;
        END IF;
    END IF;

    -- Delivery: the most specific active zone wins (PIN, PIN prefix, city, state).
    IF v_pin <> '' THEN
        SELECT * INTO v_zone
        FROM public.delivery_zones z
        WHERE z.is_active AND (
               (z.match_type = 'pincode' AND z.match_value = v_pin)
            OR (z.match_type = 'pincode_prefix' AND v_pin LIKE z.match_value || '%')
            OR (z.match_type = 'city' AND LOWER(z.match_value) = LOWER(TRIM(COALESCE(p_city, ''))))
            OR (z.match_type = 'state' AND LOWER(z.match_value) = LOWER(TRIM(COALESCE(p_state, ''))))
        )
        ORDER BY
            CASE z.match_type WHEN 'pincode' THEN 0 WHEN 'pincode_prefix' THEN 1 WHEN 'city' THEN 2 ELSE 3 END,
            LENGTH(z.match_value) DESC
        LIMIT 1;

        IF FOUND THEN
            v_shipping := v_zone.charge_paise;
            IF v_zone.free_above_paise IS NOT NULL AND v_subtotal - v_discount >= v_zone.free_above_paise THEN
                v_shipping := 0;
            END IF;
            v_zone_cod := v_zone.cod_available;
            v_zone_json := JSONB_BUILD_OBJECT(
                'name', v_zone.name,
                'charge_paise', v_zone.charge_paise,
                'free_above_paise', v_zone.free_above_paise,
                'min_days', v_zone.min_days,
                'max_days', v_zone.max_days,
                'cod_available', v_zone.cod_available
            );
        ELSIF EXISTS (SELECT 1 FROM public.delivery_zones WHERE is_active) THEN
            -- The seller has set delivery areas and this address is not in one.
            v_deliverable := FALSE;
        END IF;
        -- No delivery areas set up at all: deliver everywhere, free.
    END IF;

    -- Store switches (defaults match the seller panel's defaults).
    SELECT value -> 'methods' INTO v_methods FROM public.store_settings WHERE key = 'payment_methods';
    IF v_methods IS NOT NULL THEN
        v_cod_enabled := EXISTS (
            SELECT 1 FROM JSONB_ARRAY_ELEMENTS(v_methods) m
            WHERE m ->> 'id' = 'cod' AND (m ->> 'enabled')::BOOLEAN
        );
        v_online_enabled := EXISTS (
            SELECT 1 FROM JSONB_ARRAY_ELEMENTS(v_methods) m
            WHERE m ->> 'id' IN ('upi', 'card', 'netbanking', 'wallet') AND (m ->> 'enabled')::BOOLEAN
        );
    END IF;

    SELECT COALESCE((value ->> 'acceptOrders')::BOOLEAN, TRUE) INTO v_accept_orders
    FROM public.store_settings WHERE key = 'store_profile';
    v_accept_orders := COALESCE(v_accept_orders, TRUE);

    RETURN JSONB_BUILD_OBJECT(
        'items', v_items,
        'problems', v_problems,
        'subtotal_paise', v_subtotal,
        'discount_paise', v_discount,
        'coupon', v_coupon_json,
        'coupon_error', v_coupon_error,
        'shipping_paise', v_shipping,
        'tax_paise', 0,
        'total_paise', v_subtotal - v_discount + v_shipping,
        'address_given', v_pin <> '',
        'deliverable', v_deliverable,
        'zone', v_zone_json,
        'cod_available', v_cod_enabled AND v_zone_cod,
        'online_enabled', v_online_enabled,
        'accept_orders', v_accept_orders
    );
END;
$$;

REVOKE ALL ON FUNCTION public.checkout_calculate(UUID, TEXT, TEXT, TEXT, TEXT) FROM PUBLIC, anon, authenticated;


-- Only active customers may check out.
CREATE OR REPLACE FUNCTION public.checkout_require_customer()
RETURNS UUID
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
    v_user UUID := auth.uid();
BEGIN
    IF v_user IS NULL OR NOT EXISTS (
        SELECT 1 FROM public.profiles
        WHERE id = v_user AND role::TEXT = 'customer' AND is_active
    ) THEN
        RAISE EXCEPTION 'Only customer accounts can place orders.' USING ERRCODE = 'P0001';
    END IF;

    RETURN v_user;
END;
$$;

REVOKE ALL ON FUNCTION public.checkout_require_customer() FROM PUBLIC, anon, authenticated;


-- -----------------------------------------------------
-- 3. Quote (customer)
-- -----------------------------------------------------

CREATE OR REPLACE FUNCTION public.checkout_quote(
    p_postal_code TEXT DEFAULT NULL,
    p_city TEXT DEFAULT NULL,
    p_state TEXT DEFAULT NULL,
    p_coupon_code TEXT DEFAULT NULL
)
RETURNS JSONB
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
BEGIN
    RETURN public.checkout_calculate(
        public.checkout_require_customer(), p_postal_code, p_city, p_state, p_coupon_code
    );
END;
$$;

REVOKE ALL ON FUNCTION public.checkout_quote(TEXT, TEXT, TEXT, TEXT) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.checkout_quote(TEXT, TEXT, TEXT, TEXT) TO authenticated;


-- -----------------------------------------------------
-- 4. Cancel an unpaid online order (customer, or another checkout)
-- -----------------------------------------------------

CREATE OR REPLACE FUNCTION public.checkout_cancel_unpaid(p_order_id UUID, p_user_id UUID, p_reason TEXT)
RETURNS BOOLEAN
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
    v_updated INTEGER;
BEGIN
    UPDATE public.orders
    SET status = 'cancelled', cancellation_reason = p_reason, cancelled_at = NOW()
    WHERE id = p_order_id
      AND user_id = p_user_id
      AND payment_method = 'online'
      AND payment_status = 'pending'
      AND status = 'pending';

    GET DIAGNOSTICS v_updated = ROW_COUNT;

    IF v_updated > 0 THEN
        INSERT INTO public.order_status_history (order_id, previous_status, new_status, changed_by, notes)
        VALUES (p_order_id, 'pending', 'cancelled', p_user_id, p_reason);
    END IF;

    RETURN v_updated > 0;
END;
$$;

REVOKE ALL ON FUNCTION public.checkout_cancel_unpaid(UUID, UUID, TEXT) FROM PUBLIC, anon, authenticated;

CREATE OR REPLACE FUNCTION public.cancel_unpaid_order(p_order_id UUID)
RETURNS BOOLEAN
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
BEGIN
    RETURN public.checkout_cancel_unpaid(
        p_order_id, public.checkout_require_customer(), 'Online payment was not completed'
    );
END;
$$;

REVOKE ALL ON FUNCTION public.cancel_unpaid_order(UUID) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.cancel_unpaid_order(UUID) TO authenticated;


-- -----------------------------------------------------
-- 5. Place order (customer)
-- -----------------------------------------------------

CREATE OR REPLACE FUNCTION public.place_order(
    p_address_id UUID,
    p_payment_method TEXT,
    p_coupon_code TEXT DEFAULT NULL,
    p_notes TEXT DEFAULT NULL
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
    v_user UUID := public.checkout_require_customer();
    v_address public.addresses%ROWTYPE;
    v_quote JSONB;
    v_order_id UUID;
    v_order_number TEXT;
    v_item JSONB;
    v_notes TEXT := NULLIF(TRIM(COALESCE(p_notes, '')), '');
    v_stale RECORD;
    r RECORD;
BEGIN
    IF p_payment_method NOT IN ('cod', 'online') THEN
        RAISE EXCEPTION 'Choose a payment method.' USING ERRCODE = 'P0001';
    END IF;

    IF v_notes IS NOT NULL AND LENGTH(v_notes) > 500 THEN
        RAISE EXCEPTION 'Order notes must be at most 500 characters.' USING ERRCODE = 'P0001';
    END IF;

    SELECT * INTO v_address FROM public.addresses WHERE id = p_address_id AND user_id = v_user;
    IF NOT FOUND THEN
        RAISE EXCEPTION 'Choose a delivery address.' USING ERRCODE = 'P0001';
    END IF;

    -- One checkout at a time per customer.
    PERFORM 1 FROM public.carts WHERE user_id = v_user FOR UPDATE;

    -- An earlier online checkout that was never paid gives its stock back.
    FOR v_stale IN
        SELECT id FROM public.orders
        WHERE user_id = v_user AND payment_method = 'online'
          AND payment_status = 'pending' AND status = 'pending'
    LOOP
        PERFORM public.checkout_cancel_unpaid(v_stale.id, v_user, 'Replaced by a new checkout');
    END LOOP;

    -- Lock the stock rows and coupon so two orders cannot take the same units.
    PERFORM 1 FROM public.inventory i
    WHERE i.product_id IN (
        SELECT ci.product_id FROM public.carts c JOIN public.cart_items ci ON ci.cart_id = c.id WHERE c.user_id = v_user
    )
    ORDER BY i.product_id
    FOR UPDATE;

    IF NULLIF(TRIM(COALESCE(p_coupon_code, '')), '') IS NOT NULL THEN
        PERFORM 1 FROM public.coupons WHERE code = UPPER(TRIM(p_coupon_code)) FOR UPDATE;
    END IF;

    v_quote := public.checkout_calculate(
        v_user, v_address.postal_code, v_address.city, v_address.state, p_coupon_code
    );

    IF NOT (v_quote ->> 'accept_orders')::BOOLEAN THEN
        RAISE EXCEPTION 'The store is not taking orders right now. Please try again later.' USING ERRCODE = 'P0001';
    END IF;
    IF JSONB_ARRAY_LENGTH(v_quote -> 'items') = 0 AND JSONB_ARRAY_LENGTH(v_quote -> 'problems') = 0 THEN
        RAISE EXCEPTION 'Your cart is empty.' USING ERRCODE = 'P0001';
    END IF;
    IF JSONB_ARRAY_LENGTH(v_quote -> 'problems') > 0 THEN
        RAISE EXCEPTION '%', v_quote -> 'problems' ->> 0 USING ERRCODE = 'P0001';
    END IF;
    IF v_quote ->> 'coupon_error' IS NOT NULL THEN
        RAISE EXCEPTION '%', v_quote ->> 'coupon_error' USING ERRCODE = 'P0001';
    END IF;
    IF NOT (v_quote ->> 'deliverable')::BOOLEAN THEN
        RAISE EXCEPTION 'Sorry, we do not deliver to PIN code % yet.', v_address.postal_code USING ERRCODE = 'P0001';
    END IF;
    IF p_payment_method = 'cod' AND NOT (v_quote ->> 'cod_available')::BOOLEAN THEN
        RAISE EXCEPTION 'Cash on Delivery is not available for this address.' USING ERRCODE = 'P0001';
    END IF;
    IF p_payment_method = 'online' AND NOT (v_quote ->> 'online_enabled')::BOOLEAN THEN
        RAISE EXCEPTION 'Online payment is not available right now.' USING ERRCODE = 'P0001';
    END IF;

    -- Order number like JP261208-48213 (date in India time + random digits).
    LOOP
        v_order_number := 'JP' || TO_CHAR(NOW() AT TIME ZONE 'Asia/Kolkata', 'YYMMDD') || '-'
            || LPAD(FLOOR(RANDOM() * 100000)::TEXT, 5, '0');
        EXIT WHEN NOT EXISTS (SELECT 1 FROM public.orders WHERE order_number = v_order_number);
    END LOOP;

    INSERT INTO public.orders (
        order_number, user_id, status, payment_status, payment_method,
        subtotal_paise, tax_paise, shipping_paise, discount_paise, total_paise,
        shipping_address, customer_notes
    )
    VALUES (
        v_order_number, v_user, 'pending', 'pending', p_payment_method,
        (v_quote ->> 'subtotal_paise')::BIGINT,
        0,
        (v_quote ->> 'shipping_paise')::BIGINT,
        (v_quote ->> 'discount_paise')::BIGINT,
        (v_quote ->> 'total_paise')::BIGINT,
        JSONB_STRIP_NULLS(JSONB_BUILD_OBJECT(
            'full_name', v_address.full_name,
            'phone', v_address.phone,
            'address_line1', v_address.address_line1,
            'address_line2', v_address.address_line2,
            'landmark', v_address.landmark,
            'city', v_address.city,
            'state', v_address.state,
            'postal_code', v_address.postal_code,
            'country', v_address.country,
            'delivery_area', v_quote -> 'zone' ->> 'name',
            'min_days', (v_quote -> 'zone' ->> 'min_days')::INTEGER,
            'max_days', (v_quote -> 'zone' ->> 'max_days')::INTEGER
        )),
        v_notes
    )
    RETURNING id INTO v_order_id;

    FOR v_item IN SELECT * FROM JSONB_ARRAY_ELEMENTS(v_quote -> 'items')
    LOOP
        INSERT INTO public.order_items (
            order_id, product_id, material_id, product_name, product_sku, material_name,
            quantity, unit_price_paise, tax_paise, line_total_paise, customization
        )
        VALUES (
            v_order_id,
            (v_item ->> 'product_id')::UUID,
            (v_item ->> 'material_id')::UUID,
            v_item ->> 'product_name',
            v_item ->> 'product_sku',
            v_item ->> 'material_name',
            (v_item ->> 'quantity')::INTEGER,
            (v_item ->> 'unit_price_paise')::BIGINT,
            0,
            (v_item ->> 'line_total_paise')::BIGINT,
            COALESCE(v_item -> 'customization', '{}'::JSONB)
        );
    END LOOP;

    INSERT INTO public.order_status_history (order_id, previous_status, new_status, changed_by, notes)
    VALUES (
        v_order_id, NULL, 'pending', v_user,
        CASE p_payment_method WHEN 'cod' THEN 'Order placed (Cash on Delivery)' ELSE 'Order placed, awaiting online payment' END
    );

    -- Reserve stock for tracked products.
    FOR r IN
        SELECT oi.product_id, SUM(oi.quantity)::INTEGER AS qty
        FROM public.order_items oi
        JOIN public.inventory i ON i.product_id = oi.product_id AND i.track_inventory
        WHERE oi.order_id = v_order_id
        GROUP BY oi.product_id
    LOOP
        UPDATE public.inventory
        SET quantity_reserved = quantity_reserved + r.qty
        WHERE product_id = r.product_id;

        INSERT INTO public.inventory_movements (product_id, movement_type, quantity, reference_id, reason, performed_by)
        VALUES (r.product_id, 'stock_reserved', r.qty, v_order_id, 'Order ' || v_order_number, v_user);
    END LOOP;

    IF (v_quote ->> 'discount_paise')::BIGINT > 0 THEN
        INSERT INTO public.coupon_usage (coupon_id, user_id, order_id, discount_amount_paise)
        VALUES ((v_quote -> 'coupon' ->> 'id')::UUID, v_user, v_order_id, (v_quote ->> 'discount_paise')::BIGINT);

        UPDATE public.coupons SET usage_count = usage_count + 1
        WHERE id = (v_quote -> 'coupon' ->> 'id')::UUID;
    END IF;

    -- COD orders are final now. Online orders keep the cart until payment succeeds.
    IF p_payment_method = 'cod' THEN
        DELETE FROM public.cart_items
        WHERE cart_id IN (SELECT id FROM public.carts WHERE user_id = v_user);
    END IF;

    RETURN JSONB_BUILD_OBJECT(
        'order_id', v_order_id,
        'order_number', v_order_number,
        'payment_method', p_payment_method,
        'total_paise', (v_quote ->> 'total_paise')::BIGINT
    );
END;
$$;

REVOKE ALL ON FUNCTION public.place_order(UUID, TEXT, TEXT, TEXT) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.place_order(UUID, TEXT, TEXT, TEXT) TO authenticated;


-- -----------------------------------------------------
-- 6. Razorpay (backend only, after it has talked to Razorpay)
-- -----------------------------------------------------

CREATE OR REPLACE FUNCTION public.attach_razorpay_order(
    p_order_id UUID,
    p_razorpay_order_id TEXT,
    p_amount_paise BIGINT
)
RETURNS VOID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
BEGIN
    INSERT INTO public.payments (order_id, razorpay_order_id, amount_paise, payment_status)
    VALUES (p_order_id, p_razorpay_order_id, p_amount_paise, 'created')
    ON CONFLICT (razorpay_order_id) DO NOTHING;
END;
$$;

REVOKE ALL ON FUNCTION public.attach_razorpay_order(UUID, TEXT, BIGINT) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.attach_razorpay_order(UUID, TEXT, BIGINT) TO service_role;

-- Returns the order's state after the payment: 'paid', or 'cancelled' if
-- the order was cancelled before the payment arrived (needs a refund).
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
    v_method TEXT := CASE
        WHEN p_payment_method IN ('card', 'netbanking', 'upi', 'wallet', 'emi', 'paylater') THEN p_payment_method
        ELSE 'other'
    END;
BEGIN
    SELECT * INTO v_order FROM public.orders WHERE id = p_order_id AND user_id = p_user_id FOR UPDATE;
    IF NOT FOUND THEN
        RAISE EXCEPTION 'Order not found.' USING ERRCODE = 'P0001';
    END IF;

    UPDATE public.payments
    SET razorpay_payment_id = p_razorpay_payment_id,
        payment_status = 'captured',
        payment_method = v_method,
        gateway_metadata = COALESCE(p_metadata, '{}'::JSONB),
        paid_at = COALESCE(paid_at, NOW())
    WHERE order_id = p_order_id AND razorpay_order_id = p_razorpay_order_id;

    IF NOT FOUND THEN
        RAISE EXCEPTION 'This payment does not belong to the order.' USING ERRCODE = 'P0001';
    END IF;

    IF v_order.payment_status = 'paid' THEN
        RETURN 'paid';
    END IF;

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


-- -----------------------------------------------------
-- 7. Stock and COD payment follow the order status
-- -----------------------------------------------------

CREATE OR REPLACE FUNCTION public.orders_before_status_change()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
BEGIN
    -- Cash on Delivery is collected at the door.
    IF NEW.status = 'delivered' AND OLD.status <> 'delivered'
       AND NEW.payment_method = 'cod' AND NEW.payment_status = 'pending' THEN
        NEW.payment_status := 'paid';
    END IF;

    RETURN NEW;
END;
$$;

CREATE OR REPLACE FUNCTION public.orders_after_status_change()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
    r RECORD;
BEGIN
    -- Stock leaves the shelf when the order ships.
    IF NEW.status = 'shipped' AND OLD.status IN ('pending', 'confirmed', 'processing') THEN
        FOR r IN
            SELECT oi.product_id, SUM(oi.quantity)::INTEGER AS qty
            FROM public.order_items oi
            JOIN public.inventory i ON i.product_id = oi.product_id AND i.track_inventory
            WHERE oi.order_id = NEW.id
            GROUP BY oi.product_id
        LOOP
            UPDATE public.inventory
            SET quantity_on_hand = GREATEST(quantity_on_hand - r.qty, 0),
                quantity_reserved = GREATEST(quantity_reserved - r.qty, 0)
            WHERE product_id = r.product_id;

            INSERT INTO public.inventory_movements (product_id, movement_type, quantity, reference_id, reason, performed_by)
            VALUES (r.product_id, 'stock_sold', r.qty, NEW.id, 'Order ' || NEW.order_number || ' shipped', auth.uid());
        END LOOP;
    END IF;

    -- Cancelling before shipping gives the reserved stock back.
    IF NEW.status = 'cancelled' AND OLD.status IN ('pending', 'confirmed', 'processing') THEN
        FOR r IN
            SELECT oi.product_id, SUM(oi.quantity)::INTEGER AS qty
            FROM public.order_items oi
            JOIN public.inventory i ON i.product_id = oi.product_id AND i.track_inventory
            WHERE oi.order_id = NEW.id
            GROUP BY oi.product_id
        LOOP
            UPDATE public.inventory
            SET quantity_reserved = GREATEST(quantity_reserved - r.qty, 0)
            WHERE product_id = r.product_id;

            INSERT INTO public.inventory_movements (product_id, movement_type, quantity, reference_id, reason, performed_by)
            VALUES (r.product_id, 'stock_released', r.qty, NEW.id, 'Order ' || NEW.order_number || ' cancelled', auth.uid());
        END LOOP;

        -- An unpaid cancelled order frees its coupon use.
        IF NEW.payment_status = 'pending' THEN
            UPDATE public.coupons c
            SET usage_count = GREATEST(c.usage_count - 1, 0)
            FROM public.coupon_usage cu
            WHERE cu.order_id = NEW.id AND cu.coupon_id = c.id;

            DELETE FROM public.coupon_usage WHERE order_id = NEW.id;
        END IF;
    END IF;

    RETURN NEW;
END;
$$;

REVOKE ALL ON FUNCTION public.orders_before_status_change() FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.orders_after_status_change() FROM PUBLIC, anon, authenticated;

DROP TRIGGER IF EXISTS orders_before_status_change ON public.orders;
CREATE TRIGGER orders_before_status_change
BEFORE UPDATE OF status ON public.orders
FOR EACH ROW
WHEN (OLD.status IS DISTINCT FROM NEW.status)
EXECUTE FUNCTION public.orders_before_status_change();

DROP TRIGGER IF EXISTS orders_after_status_change ON public.orders;
CREATE TRIGGER orders_after_status_change
AFTER UPDATE OF status ON public.orders
FOR EACH ROW
WHEN (OLD.status IS DISTINCT FROM NEW.status)
EXECUTE FUNCTION public.orders_after_status_change();


-- -----------------------------------------------------
-- 8. Switch Cash on Delivery on (only if the seller has not saved
--    payment methods yet; their saved choice is never overwritten)
-- -----------------------------------------------------

INSERT INTO public.store_settings (key, value)
VALUES (
    'payment_methods',
    '{"methods": [
        {"id": "upi", "name": "UPI", "description": "Google Pay, PhonePe, Paytm and other UPI apps", "enabled": true},
        {"id": "card", "name": "Credit / Debit Card", "description": "Visa, Mastercard, RuPay and other supported cards", "enabled": true},
        {"id": "netbanking", "name": "Net Banking", "description": "Online bank payments", "enabled": true},
        {"id": "wallet", "name": "Wallets", "description": "Supported mobile wallets", "enabled": false},
        {"id": "cod", "name": "Cash on Delivery", "description": "Pay when the order is delivered", "enabled": true}
    ]}'::JSONB
)
ON CONFLICT (key) DO NOTHING;
