-- ==========================================
-- 000: SHARED TRIGGER FUNCTION
-- Migrations 033 and 036 use it, so it must exist before them when the
-- database is rebuilt from these files. Safe to run more than once.
-- ==========================================

CREATE OR REPLACE FUNCTION public.set_updated_at()
RETURNS TRIGGER
LANGUAGE plpgsql
SET search_path = ''
AS $$
BEGIN
    NEW.updated_at = NOW();
    RETURN NEW;
END;
$$;
