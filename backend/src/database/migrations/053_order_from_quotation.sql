-- ==========================================
-- 053: ORDER FROM A QUOTATION
--
-- The customer accepts the quotation of a custom request, it goes into the
-- cart and is ordered like any shop product.
--
-- 1. cart_items: a line is a shop product OR a quotation.
-- 2. order_items: remembers the request a line came from.
-- 3. respond_to_quotation(): the customer accepts, or asks for changes.
-- 4. A changed or withdrawn quotation leaves the cart by itself.
-- 5. The request follows its order: approved, in progress, completed, and
--    back to "quoted" when the order is cancelled.
-- 6. checkout_calculate() also prices quotations.
--
-- Run after 052. Safe to run more than once. Changes no existing data, and
-- the website from before this change keeps working with it.
-- ==========================================

BEGIN;

-- 1. CART --------------------------------------------------------------------

ALTER TABLE public.cart_items ALTER COLUMN product_id DROP NOT NULL;
ALTER TABLE public.cart_items
    ADD COLUMN IF NOT EXISTS service_request_id UUID REFERENCES public.service_requests(id) ON DELETE CASCADE;

ALTER TABLE public.cart_items DROP CONSTRAINT IF EXISTS cart_items_product_or_quotation;
ALTER TABLE public.cart_items ADD CONSTRAINT cart_items_product_or_quotation CHECK (
    (product_id IS NOT NULL AND service_request_id IS NULL)
    OR (product_id IS NULL AND service_request_id IS NOT NULL AND material_id IS NULL AND quantity = 1)
);

CREATE UNIQUE INDEX IF NOT EXISTS idx_cart_items_unique_quotation
    ON public.cart_items (cart_id, service_request_id) WHERE service_request_id IS NOT NULL;
CREATE INDEX IF NOT EXISTS idx_cart_items_service_request_id
    ON public.cart_items (service_request_id) WHERE service_request_id IS NOT NULL;

-- 2. ORDER LINES -------------------------------------------------------------

ALTER TABLE public.order_items
    ADD COLUMN IF NOT EXISTS service_request_id UUID REFERENCES public.service_requests(id) ON DELETE SET NULL;
CREATE INDEX IF NOT EXISTS idx_order_items_service_request_id
    ON public.order_items (service_request_id) WHERE service_request_id IS NOT NULL;

CREATE OR REPLACE FUNCTION public.order_items_link_request()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
BEGIN
    NEW.service_request_id := (NEW.customization -> 'quotation' ->> 'requestId')::UUID;
    RETURN NEW;
END;
$$;
REVOKE ALL ON FUNCTION public.order_items_link_request() FROM PUBLIC, anon, authenticated;

DROP TRIGGER IF EXISTS order_items_link_request ON public.order_items;
CREATE TRIGGER order_items_link_request
    BEFORE INSERT ON public.order_items
    FOR EACH ROW EXECUTE FUNCTION public.order_items_link_request();

-- 3. THE CUSTOMER'S ANSWER ---------------------------------------------------

CREATE OR REPLACE FUNCTION public.respond_to_quotation(
    p_request_id UUID,
    p_accept BOOLEAN,
    p_message TEXT DEFAULT NULL
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
    v_user UUID := public.checkout_require_customer();
    v_request public.service_requests%ROWTYPE;
    v_message TEXT := NULLIF(TRIM(COALESCE(p_message, '')), '');
    v_cart UUID;
BEGIN
    SELECT * INTO v_request FROM public.service_requests
    WHERE id = p_request_id AND user_id = v_user FOR UPDATE;
    IF NOT FOUND THEN
        RAISE EXCEPTION 'Request not found.' USING ERRCODE = 'P0001';
    END IF;
    IF v_request.status <> 'quoted' OR COALESCE(v_request.quoted_price_paise, 0) <= 0 THEN
        RAISE EXCEPTION 'This quotation is no longer open. Refresh the page to see its status.' USING ERRCODE = 'P0001';
    END IF;

    IF p_accept THEN
        IF (v_request.requirements -> 'quotation' ->> 'validUntil')::TIMESTAMPTZ < NOW() THEN
            RAISE EXCEPTION 'This quotation has expired. Ask us for a new one.' USING ERRCODE = 'P0001';
        END IF;

        INSERT INTO public.carts (user_id, status) VALUES (v_user, 'active') ON CONFLICT DO NOTHING;
        SELECT id INTO v_cart FROM public.carts WHERE user_id = v_user AND status::TEXT = 'active' LIMIT 1;

        INSERT INTO public.cart_items (cart_id, service_request_id, quantity, price_at_addition_paise)
        VALUES (v_cart, p_request_id, 1, v_request.quoted_price_paise
            - GREATEST(COALESCE((v_request.requirements -> 'quotation' ->> 'deliveryChargePaise')::BIGINT, 0), 0))
        ON CONFLICT DO NOTHING;
    ELSE
        IF v_message IS NULL OR LENGTH(v_message) > 1000 THEN
            RAISE EXCEPTION 'Tell us what to change (up to 1000 characters).' USING ERRCODE = 'P0001';
        END IF;
    END IF;

    UPDATE public.service_requests
    SET status = CASE WHEN p_accept THEN status ELSE 'under_review' END,
        requirements = JSONB_SET(
            requirements, '{quotation}',
            COALESCE(requirements -> 'quotation', '{}'::JSONB) || JSONB_BUILD_OBJECT('response', JSONB_STRIP_NULLS(JSONB_BUILD_OBJECT(
                'answer', CASE WHEN p_accept THEN 'accepted' ELSE 'changes' END,
                'message', v_message,
                'at', NOW()
            )))
        )
    WHERE id = p_request_id;

    RETURN JSONB_BUILD_OBJECT(
        'id', p_request_id, 'request_number', v_request.request_number,
        'title', v_request.title, 'accepted', p_accept
    );
END;
$$;
REVOKE ALL ON FUNCTION public.respond_to_quotation(UUID, BOOLEAN, TEXT) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.respond_to_quotation(UUID, BOOLEAN, TEXT) TO authenticated;

-- 4. A CHANGED QUOTATION LEAVES THE CART -------------------------------------

CREATE OR REPLACE FUNCTION public.service_requests_clear_cart()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
BEGIN
    IF NEW.status <> 'quoted'
       OR NEW.quoted_price_paise IS DISTINCT FROM OLD.quoted_price_paise
       OR NEW.requirements -> 'quotation' -> 'lines' IS DISTINCT FROM OLD.requirements -> 'quotation' -> 'lines' THEN
        DELETE FROM public.cart_items WHERE service_request_id = NEW.id;
    END IF;
    RETURN NULL;
END;
$$;
REVOKE ALL ON FUNCTION public.service_requests_clear_cart() FROM PUBLIC, anon, authenticated;

DROP TRIGGER IF EXISTS service_requests_clear_cart ON public.service_requests;
CREATE TRIGGER service_requests_clear_cart
    AFTER UPDATE ON public.service_requests
    FOR EACH ROW EXECUTE FUNCTION public.service_requests_clear_cart();

-- 5. THE REQUEST FOLLOWS ITS ORDER -------------------------------------------

CREATE OR REPLACE FUNCTION public.sync_requests_with_order(p_order_id UUID)
RETURNS VOID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
    v_order public.orders%ROWTYPE;
    v_status TEXT;
BEGIN
    SELECT * INTO v_order FROM public.orders WHERE id = p_order_id;

    -- An online checkout that is not paid yet is not an order.
    v_status := CASE
        WHEN v_order.status::TEXT = 'cancelled' THEN 'quoted'
        WHEN v_order.payment_method = 'online' AND v_order.payment_status::TEXT = 'pending' THEN NULL
        WHEN v_order.status::TEXT IN ('pending', 'confirmed') THEN 'approved'
        WHEN v_order.status::TEXT IN ('processing', 'shipped') THEN 'in_progress'
        WHEN v_order.status::TEXT = 'delivered' THEN 'completed'
    END;
    IF v_status IS NULL THEN RETURN; END IF;

    UPDATE public.service_requests sr
    SET status = v_status,
        completed_at = CASE WHEN v_status = 'completed' THEN COALESCE(sr.completed_at, NOW()) END
    WHERE sr.id IN (SELECT oi.service_request_id FROM public.order_items oi WHERE oi.order_id = p_order_id)
      -- A paid order counts whatever happened to the request meanwhile.
      AND (v_status <> 'quoted' OR sr.status IN ('approved', 'in_progress', 'completed'))
      AND sr.status <> v_status
      -- Cancelled, but ordered again in the meantime.
      AND NOT (v_status = 'quoted' AND EXISTS (
          SELECT 1 FROM public.order_items oi JOIN public.orders o ON o.id = oi.order_id
          WHERE oi.service_request_id = sr.id AND o.id <> p_order_id AND o.status::TEXT <> 'cancelled'
            AND NOT (o.payment_method = 'online' AND o.payment_status::TEXT = 'pending')
      ));
END;
$$;
REVOKE ALL ON FUNCTION public.sync_requests_with_order(UUID) FROM PUBLIC, anon, authenticated;

CREATE OR REPLACE FUNCTION public.orders_sync_requests()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
BEGIN
    IF TG_TABLE_NAME = 'orders' THEN
        PERFORM public.sync_requests_with_order(NEW.id);
    ELSE
        PERFORM public.sync_requests_with_order(NEW.order_id);
    END IF;
    RETURN NULL;
END;
$$;
REVOKE ALL ON FUNCTION public.orders_sync_requests() FROM PUBLIC, anon, authenticated;

DROP TRIGGER IF EXISTS orders_sync_requests ON public.orders;
CREATE TRIGGER orders_sync_requests
    AFTER UPDATE OF status, payment_status ON public.orders
    FOR EACH ROW EXECUTE FUNCTION public.orders_sync_requests();

DROP TRIGGER IF EXISTS order_items_sync_requests ON public.order_items;
CREATE TRIGGER order_items_sync_requests
    AFTER INSERT ON public.order_items
    FOR EACH ROW WHEN (NEW.service_request_id IS NOT NULL)
    EXECUTE FUNCTION public.orders_sync_requests();

-- 6. CHECKOUT PRICES ---------------------------------------------------------
-- As in migration 043, with the parts marked "quotation" added.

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
    v_has_shop BOOLEAN;
    v_quoted BIGINT := 0;          -- accepted quotations, without their delivery
    v_quoted_delivery BIGINT := 0;
    v_quotation JSONB;
    v_lines JSONB;
    v_line JSONB;
    v_sum BIGINT;
    v_delivery BIGINT;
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
            -- Only an accepted quotation (below) may link a line to a request.
            'customization', COALESCE(r.customization, '{}'::JSONB) - 'quotation'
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

    v_has_shop := JSONB_ARRAY_LENGTH(v_items) > 0;

    -- Accepted quotations: the lines and prices are the seller's, read from
    -- the request, never from the cart.
    FOR r IN
        SELECT ci.id AS cart_item_id, sr.id AS request_id, sr.request_number, sr.title,
               sr.status, sr.user_id, sr.quoted_price_paise, sr.requirements
        FROM public.carts c
        JOIN public.cart_items ci ON ci.cart_id = c.id
        JOIN public.service_requests sr ON sr.id = ci.service_request_id
        WHERE c.user_id = p_user_id
        ORDER BY ci.created_at, ci.id
    LOOP
        v_quotation := COALESCE(r.requirements -> 'quotation', '{}'::JSONB);
        v_delivery := GREATEST(COALESCE((v_quotation ->> 'deliveryChargePaise')::BIGINT, 0), 0);
        v_lines := CASE WHEN JSONB_TYPEOF(v_quotation -> 'lines') = 'array' THEN v_quotation -> 'lines'
            -- Quotations from before they had lines
            ELSE JSONB_BUILD_ARRAY(JSONB_BUILD_OBJECT('name', r.title, 'quantity', 1, 'unitPaise', r.quoted_price_paise - v_delivery))
        END;
        SELECT SUM((l ->> 'quantity')::BIGINT * (l ->> 'unitPaise')::BIGINT) INTO v_sum
        FROM JSONB_ARRAY_ELEMENTS(v_lines) l;

        IF r.user_id <> p_user_id OR r.status <> 'quoted' OR COALESCE(r.quoted_price_paise, 0) <= 0
           OR v_sum IS DISTINCT FROM r.quoted_price_paise - v_delivery THEN
            v_problems := v_problems || TO_JSONB('The quotation for ' || r.title || ' has changed. Remove it from your cart and open My Requests.');
            CONTINUE;
        END IF;
        IF (v_quotation ->> 'validUntil')::TIMESTAMPTZ < NOW() THEN
            v_problems := v_problems || TO_JSONB('The quotation for ' || r.title || ' has expired. Remove it from your cart and ask us for a new one.');
            CONTINUE;
        END IF;

        v_quoted := v_quoted + v_sum;
        v_quoted_delivery := v_quoted_delivery + v_delivery;

        FOR v_line IN SELECT * FROM JSONB_ARRAY_ELEMENTS(v_lines)
        LOOP
            v_items := v_items || JSONB_BUILD_OBJECT(
                'cart_item_id', r.cart_item_id,
                'product_id', NULL,
                'material_id', NULL,
                'product_name', LEFT(v_line ->> 'name', 200),
                'product_sku', NULL,
                'material_name', LEFT(NULLIF(v_line ->> 'material', ''), 100),
                'quantity', (v_line ->> 'quantity')::INTEGER,
                'unit_price_paise', (v_line ->> 'unitPaise')::BIGINT,
                'line_total_paise', (v_line ->> 'quantity')::BIGINT * (v_line ->> 'unitPaise')::BIGINT,
                'customization', JSONB_BUILD_OBJECT('quotation', JSONB_STRIP_NULLS(JSONB_BUILD_OBJECT(
                    'requestId', r.request_id,
                    'requestNumber', r.request_number,
                    'weightGrams', v_line -> 'weightGrams',
                    'imagePath', v_line -> 'imagePath',
                    'productId', v_line -> 'productId'
                )))
            );
        END LOOP;
    END LOOP;

    -- Coupon (for shop products; a quoted price is final).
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
        ELSIF NOT v_has_shop AND v_quoted > 0 THEN
            v_coupon_error := 'Coupons are for shop products. Your quoted price stays as it is.';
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

    -- A quotation has its own delivery charge; the store's is for shop products.
    IF v_quoted > 0 AND NOT v_has_shop THEN
        v_shipping := 0;
    END IF;
    v_shipping := v_shipping + v_quoted_delivery;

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
    v_subtotal := v_subtotal + v_quoted;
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

COMMIT;
