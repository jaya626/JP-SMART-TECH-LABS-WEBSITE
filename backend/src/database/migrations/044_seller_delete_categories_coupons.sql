-- ==========================================
-- 044: SELLERS CAN DELETE CATEGORIES AND COUPONS
--
-- Before this, only admins could. The foreign keys still refuse to delete a
-- category that has products (archived ones included) or a coupon that has
-- been used on an order.
--
-- Run after 043. Safe to run more than once. Changes no existing data.
-- ==========================================

BEGIN;

DROP POLICY IF EXISTS "Admins can delete categories" ON public.categories;
DROP POLICY IF EXISTS "Staff can delete categories" ON public.categories;
CREATE POLICY "Staff can delete categories"
ON public.categories
FOR DELETE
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

DROP POLICY IF EXISTS "Admins can delete coupons" ON public.coupons;
DROP POLICY IF EXISTS "Staff can delete coupons" ON public.coupons;
CREATE POLICY "Staff can delete coupons"
ON public.coupons
FOR DELETE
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

COMMIT;
