-- =====================================================
-- Migration: 037_shipping_and_payment_modes
-- Purpose: Seller-controlled shipping charge and the two checkout modes.
--
--   * Store management > Shipping saves store_settings key 'shipping':
--       { "chargePaise": 4900, "freeAbovePaise": 99900 }
--     The charge is added to every order (0 = free shipping). A delivery
--     location (delivery_zones) with its own charge replaces it for that area.
--   * Payment methods are now two switches: 'online' (Razorpay) and 'cod'.
--     The old per-method switches (upi, card, netbanking, wallet) still
--     count as "online" until the seller saves the new settings.
--   * The quote also returns 'cod_enabled' (the store switch, before the
--     delivery location's rule) so checkout can say why COD is off.
--
-- Only checkout_calculate changes; checkout_quote and place_order call it.
-- Safe to run more than once.
-- =====================================================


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
    SELECT value -> 'methods' INTO v_methods FROM public.store_settings WHERE key = 'payment_methods';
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
        'cod_enabled', v_cod_enabled,
        'free_shipping_above_paise', v_flat_free,
        'online_enabled', v_online_enabled,
        'accept_orders', v_accept_orders
    );
END;
$$;

REVOKE ALL ON FUNCTION public.checkout_calculate(UUID, TEXT, TEXT, TEXT, TEXT) FROM PUBLIC, anon, authenticated;
