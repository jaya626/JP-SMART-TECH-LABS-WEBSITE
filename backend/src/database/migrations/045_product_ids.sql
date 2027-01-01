-- ==========================================
-- 045: PRODUCT IDS  JP + Y + MM + NNNNN
--
--   JP     brand code
--   Y      last digit of the year (7 = 2027)
--   MM     month, 01-12 (India time)
--   NNNNN  running number, starts again at 00001 every month
--
-- Example: the first product of January 2027 is JP70100001.
--
-- The database gives every new product its ID (products.sku), so two
-- products saved at the same moment never get the same one. Existing
-- products are renumbered by the month they were added.
--
-- Run after 044. Safe to run more than once.
-- ==========================================

BEGIN;

-- 1. THE LAST NUMBER USED IN EACH MONTH

CREATE TABLE IF NOT EXISTS public.product_id_counters (
    prefix TEXT PRIMARY KEY,
    last_number INTEGER NOT NULL DEFAULT 0
);

-- No policies: only the functions below use it.
ALTER TABLE public.product_id_counters ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.product_id_counters FROM PUBLIC, anon, authenticated, service_role;

-- 2. THE NEXT ID FOR A MONTH

CREATE OR REPLACE FUNCTION public.next_product_id(p_at TIMESTAMPTZ)
RETURNS TEXT
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO ''
AS $$
DECLARE
    v_local TIMESTAMP := p_at AT TIME ZONE 'Asia/Kolkata';
    v_prefix TEXT := 'JP' || RIGHT(TO_CHAR(v_local, 'YYYY'), 1) || TO_CHAR(v_local, 'MM');
    v_number INTEGER;
    v_id TEXT;
BEGIN
    LOOP
        INSERT INTO public.product_id_counters AS c (prefix, last_number)
        VALUES (v_prefix, 1)
        ON CONFLICT (prefix) DO UPDATE SET last_number = c.last_number + 1
        RETURNING c.last_number INTO v_number;

        IF v_number > 99999 THEN
            RAISE EXCEPTION 'No product IDs are left for this month.' USING ERRCODE = 'P0001';
        END IF;

        v_id := v_prefix || LPAD(v_number::TEXT, 5, '0');
        EXIT WHEN NOT EXISTS (SELECT 1 FROM public.products WHERE sku = v_id);
    END LOOP;

    RETURN v_id;
END;
$$;

REVOKE ALL ON FUNCTION public.next_product_id(TIMESTAMPTZ) FROM PUBLIC, anon, authenticated, service_role;

-- 3. EVERY NEW PRODUCT GETS ONE, WHATEVER THE APP SENDS

CREATE OR REPLACE FUNCTION public.assign_product_id()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO ''
AS $$
BEGIN
    NEW.sku := public.next_product_id(NOW());
    RETURN NEW;
END;
$$;

REVOKE ALL ON FUNCTION public.assign_product_id() FROM PUBLIC, anon, authenticated, service_role;

DROP TRIGGER IF EXISTS assign_product_id ON public.products;
CREATE TRIGGER assign_product_id
BEFORE INSERT ON public.products
FOR EACH ROW EXECUTE FUNCTION public.assign_product_id();

-- 4. RENUMBER EXISTING PRODUCTS
-- Within a month, products in the shop come first, then archived ones,
-- each in the order they were added. Past orders keep the ID they were
-- placed with.

DO $$
DECLARE
    r RECORD;
BEGIN
    FOR r IN
        SELECT id, created_at
        FROM public.products
        WHERE sku !~ '^JP[0-9](0[1-9]|1[0-2])[0-9]{5}$'
        ORDER BY (status = 'archived'), created_at, name, id
    LOOP
        UPDATE public.products
        SET sku = public.next_product_id(r.created_at)
        WHERE id = r.id;
    END LOOP;
END;
$$;

COMMIT;
