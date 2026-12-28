-- ==========================================
-- 043: ORDER RULES
--
-- 1. Coupons can be limited to a customer's first order.
-- 2. Cash on Delivery: at most 3 orders waiting for confirmation, and an
--    optional maximum order value (Seller > Payments).
-- 3. A confirmed online payment removes only the ordered items from the
--    cart, not items added while paying.
-- 4. Invoice numbers: one running series per financial year, such as
--    JP/26-27/00001, given when an order is confirmed. Orders already
--    confirmed keep the number printed on their invoice.
-- 5. A custom request can be in the seller inbox only once.
--
-- Run after 042. Safe to run more than once. Changes no existing order,
-- price or stock.
-- ==========================================

BEGIN;

-- 1 and 2. CHECKOUT RULES ----------------------------------------------------

ALTER TABLE public.coupons
    ADD COLUMN IF NOT EXISTS first_order_only BOOLEAN NOT NULL DEFAULT FALSE;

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
    v_cod_enabled BOOLEAN := TRUE; -- matches the seller panel's default (both modes on)
    v_online_enabled BOOLEAN := TRUE;
    v_accept_orders BOOLEAN := TRUE;
    v_ship_settings JSONB;
    v_flat_free BIGINT := NULL;
    v_total BIGINT;
    v_cod_max BIGINT := 0;
    v_cod_message TEXT := NULL;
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
        ELSIF v_coupon.first_order_only AND EXISTS (
            -- An online checkout that was never paid is not an order yet.
            SELECT 1 FROM public.orders o
            WHERE o.user_id = p_user_id AND o.status::TEXT <> 'cancelled'
              AND NOT (o.payment_method = 'online' AND o.payment_status::TEXT = 'pending')
        ) THEN
            v_coupon_error := 'This coupon is for your first order only.';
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

    -- Shipping charge set by the seller (Store management > Shipping).
    -- Applies to every order unless a delivery location sets its own.
    SELECT value INTO v_ship_settings FROM public.store_settings WHERE key = 'shipping';
    IF v_ship_settings IS NOT NULL THEN
        v_shipping := GREATEST(COALESCE(NULLIF(v_ship_settings ->> 'chargePaise', '')::BIGINT, 0), 0);
        v_flat_free := NULLIF(GREATEST(COALESCE(NULLIF(v_ship_settings ->> 'freeAbovePaise', '')::BIGINT, 0), 0), 0);
        IF v_flat_free IS NOT NULL AND v_subtotal - v_discount >= v_flat_free THEN
            v_shipping := 0;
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
        -- No delivery areas set up at all: deliver everywhere at the store's shipping charge.
    END IF;

    -- Store switches (defaults match the seller panel's defaults).
    SELECT value -> 'methods', GREATEST(COALESCE(NULLIF(value ->> 'codMaxPaise', '')::BIGINT, 0), 0)
    INTO v_methods, v_cod_max
    FROM public.store_settings WHERE key = 'payment_methods';
    IF v_methods IS NOT NULL THEN
        v_cod_enabled := EXISTS (
            SELECT 1 FROM JSONB_ARRAY_ELEMENTS(v_methods) m
            WHERE m ->> 'id' = 'cod' AND (m ->> 'enabled')::BOOLEAN
        );
        v_online_enabled := EXISTS (
            SELECT 1 FROM JSONB_ARRAY_ELEMENTS(v_methods) m
            WHERE m ->> 'id' IN ('online', 'upi', 'card', 'netbanking', 'wallet') AND (m ->> 'enabled')::BOOLEAN
        );
    END IF;

    SELECT COALESCE((value ->> 'acceptOrders')::BOOLEAN, TRUE) INTO v_accept_orders
    FROM public.store_settings WHERE key = 'store_profile';
    v_accept_orders := COALESCE(v_accept_orders, TRUE);

    -- Cash on Delivery reserves stock without payment, so it is limited:
    -- at most 3 orders waiting for confirmation, and the seller's maximum
    -- order value (0 = no maximum).
    v_total := v_subtotal - v_discount + v_shipping;
    IF (
        SELECT COUNT(*) FROM public.orders o
        WHERE o.user_id = p_user_id AND o.payment_method = 'cod' AND o.status::TEXT = 'pending'
    ) >= 3 THEN
        v_cod_message := 'You already have 3 Cash on Delivery orders waiting for confirmation. '
            || 'You can place another once we confirm one of them.';
    ELSIF COALESCE(v_cod_max, 0) > 0 AND v_total > v_cod_max THEN
        v_cod_message := 'Cash on Delivery is available for orders up to ₹'
            || TO_CHAR(v_cod_max / 100.0, 'FM999999990.00') || '.';
    END IF;

    RETURN JSONB_BUILD_OBJECT(
        'items', v_items,
        'problems', v_problems,
        'subtotal_paise', v_subtotal,
        'discount_paise', v_discount,
        'coupon', v_coupon_json,
        'coupon_error', v_coupon_error,
        'shipping_paise', v_shipping,
        'tax_paise', 0,
        'total_paise', v_total,
        'address_given', v_pin <> '',
        'deliverable', v_deliverable,
        'zone', v_zone_json,
        'cod_available', v_cod_enabled AND v_zone_cod AND v_cod_message IS NULL,
        'cod_message', v_cod_message,
        'cod_enabled', v_cod_enabled,
        'free_shipping_above_paise', v_flat_free,
        'online_enabled', v_online_enabled,
        'accept_orders', v_accept_orders
    );
END;
$$;

REVOKE ALL ON FUNCTION public.checkout_calculate(UUID, TEXT, TEXT, TEXT, TEXT) FROM PUBLIC, anon, authenticated;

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
        RAISE EXCEPTION '%', COALESCE(v_quote ->> 'cod_message', 'Cash on Delivery is not available for this address.')
            USING ERRCODE = 'P0001';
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
    ELSE
        -- Marks what this order holds, so paying removes only these items
        -- (NOW() is also the order's created_at).
        UPDATE public.cart_items SET updated_at = NOW()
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

-- 3. CART AFTER AN ONLINE PAYMENT --------------------------------------------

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

    -- Only what was ordered: items added or changed while paying stay.
    DELETE FROM public.cart_items
    WHERE cart_id IN (SELECT id FROM public.carts WHERE user_id = p_user_id)
      AND updated_at <= v_order.created_at;

    RETURN 'paid';
END;
$$;

REVOKE ALL ON FUNCTION public.confirm_razorpay_payment(UUID, UUID, TEXT, TEXT, TEXT, JSONB) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.confirm_razorpay_payment(UUID, UUID, TEXT, TEXT, TEXT, JSONB) TO service_role;

-- 4. INVOICE NUMBERS ---------------------------------------------------------

ALTER TABLE public.orders ADD COLUMN IF NOT EXISTS invoice_number TEXT;
CREATE UNIQUE INDEX IF NOT EXISTS orders_invoice_number_key
    ON public.orders (invoice_number) WHERE invoice_number IS NOT NULL;

CREATE TABLE IF NOT EXISTS public.invoice_counters (
    financial_year TEXT PRIMARY KEY,
    last_number INTEGER NOT NULL DEFAULT 0
);
ALTER TABLE public.invoice_counters ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.invoice_counters FROM PUBLIC, anon, authenticated;

CREATE OR REPLACE FUNCTION public.assign_invoice_number()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
    v_date DATE := (NOW() AT TIME ZONE 'Asia/Kolkata')::DATE;
    v_start INTEGER;
    v_year TEXT;
    v_number INTEGER;
BEGIN
    -- Only this function gives numbers; they never change afterwards.
    NEW.invoice_number := OLD.invoice_number;

    IF OLD.invoice_number IS NULL AND OLD.status::TEXT = 'pending'
       AND NEW.status::TEXT IN ('confirmed', 'processing', 'shipped', 'delivered') THEN
        -- The Indian financial year starts on 1 April.
        v_start := EXTRACT(YEAR FROM v_date)::INTEGER
            - CASE WHEN EXTRACT(MONTH FROM v_date) < 4 THEN 1 ELSE 0 END;
        v_year := LPAD((v_start % 100)::TEXT, 2, '0') || '-' || LPAD(((v_start + 1) % 100)::TEXT, 2, '0');

        INSERT INTO public.invoice_counters AS c (financial_year, last_number)
        VALUES (v_year, 1)
        ON CONFLICT (financial_year) DO UPDATE SET last_number = c.last_number + 1
        RETURNING c.last_number INTO v_number;

        -- Never shortens a number above 99999.
        NEW.invoice_number := 'JP/' || v_year || '/'
            || LPAD(v_number::TEXT, GREATEST(5, LENGTH(v_number::TEXT)), '0');
    END IF;

    RETURN NEW;
END;
$$;

REVOKE ALL ON FUNCTION public.assign_invoice_number() FROM PUBLIC, anon, authenticated;

DROP TRIGGER IF EXISTS orders_assign_invoice_number ON public.orders;
CREATE TRIGGER orders_assign_invoice_number
    BEFORE UPDATE ON public.orders
    FOR EACH ROW EXECUTE FUNCTION public.assign_invoice_number();

-- 5. INBOX -------------------------------------------------------------------

CREATE UNIQUE INDEX IF NOT EXISTS contact_messages_service_request_key
    ON public.contact_messages (service_request_id) WHERE service_request_id IS NOT NULL;

COMMIT;
