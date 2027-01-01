-- ==========================================
-- 052: BILL NUMBERS  BILL/JP/YY-YY/ORDER-DATE-RANDOM
--
-- The same numbers as migration 046, starting with BILL instead of INV:
--   order JP270101-48213  ->  BILL/JP/26-27/270101-48213
-- Only the prefix differs. A number already saved with an order stays.
--
-- Run after 046. Safe to run more than once. Changes no existing data.
-- ==========================================

CREATE OR REPLACE FUNCTION public.assign_invoice_number()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO ''
AS $$
DECLARE
    v_date DATE := (COALESCE(NEW.placed_at, NEW.created_at) AT TIME ZONE 'Asia/Kolkata')::DATE;
    v_start INTEGER;
BEGIN
    -- Only this function gives numbers; they never change afterwards.
    NEW.invoice_number := OLD.invoice_number;

    IF OLD.invoice_number IS NULL AND OLD.status::TEXT = 'pending'
       AND NEW.status::TEXT IN ('confirmed', 'processing', 'shipped', 'delivered') THEN
        -- The Indian financial year starts on 1 April.
        v_start := EXTRACT(YEAR FROM v_date)::INTEGER
            - CASE WHEN EXTRACT(MONTH FROM v_date) < 4 THEN 1 ELSE 0 END;

        NEW.invoice_number := 'BILL/JP/'
            || LPAD((v_start % 100)::TEXT, 2, '0') || '-' || LPAD(((v_start + 1) % 100)::TEXT, 2, '0')
            || '/' || REGEXP_REPLACE(NEW.order_number, '^JP-?', '');
    END IF;

    RETURN NEW;
END;
$$;

REVOKE ALL ON FUNCTION public.assign_invoice_number() FROM PUBLIC, anon, authenticated;
