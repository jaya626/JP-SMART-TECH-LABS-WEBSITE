-- =====================================================
-- JP SMART TECH LABS
-- Migration: 033_seller_management.sql
-- Purpose: Tables and permissions the seller panel needs:
--   * store_settings     - store profile, business details,
--                          payment-method switches, notification choices
--   * delivery_zones     - delivery charges and times by state / PIN code
--   * business_expenses  - operating expenses for profit & loss
--   * products.cost_price_paise - unit cost for margin reporting
--   * staff may update order status, add status history and
--     record shipments (order management)
-- Staff = an active profile with role seller or admin, matching the
-- existing policies.
-- =====================================================

-- -----------------------------------------------------
-- 1. STORE SETTINGS (key/value, one row per settings group)
-- -----------------------------------------------------

CREATE TABLE IF NOT EXISTS public.store_settings (
    key VARCHAR(50) PRIMARY KEY,
    value JSONB NOT NULL DEFAULT '{}'::jsonb,
    updated_by UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),

    CONSTRAINT store_settings_key_check
        CHECK (key ~ '^[a-z][a-z0-9_]{1,49}$'),
    CONSTRAINT store_settings_value_object
        CHECK (jsonb_typeof(value) = 'object')
);

ALTER TABLE public.store_settings ENABLE ROW LEVEL SECURITY;

DROP TRIGGER IF EXISTS set_updated_at ON public.store_settings;
CREATE TRIGGER set_updated_at
BEFORE UPDATE ON public.store_settings
FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

DROP POLICY IF EXISTS "Staff can view store settings" ON public.store_settings;
CREATE POLICY "Staff can view store settings"
ON public.store_settings FOR SELECT TO authenticated
USING (EXISTS (
    SELECT 1 FROM public.profiles
    WHERE profiles.id = (SELECT auth.uid())
      AND profiles.role IN ('seller', 'admin')
      AND profiles.is_active = TRUE
));

DROP POLICY IF EXISTS "Staff can create store settings" ON public.store_settings;
CREATE POLICY "Staff can create store settings"
ON public.store_settings FOR INSERT TO authenticated
WITH CHECK (EXISTS (
    SELECT 1 FROM public.profiles
    WHERE profiles.id = (SELECT auth.uid())
      AND profiles.role IN ('seller', 'admin')
      AND profiles.is_active = TRUE
));

DROP POLICY IF EXISTS "Staff can update store settings" ON public.store_settings;
CREATE POLICY "Staff can update store settings"
ON public.store_settings FOR UPDATE TO authenticated
USING (EXISTS (
    SELECT 1 FROM public.profiles
    WHERE profiles.id = (SELECT auth.uid())
      AND profiles.role IN ('seller', 'admin')
      AND profiles.is_active = TRUE
))
WITH CHECK (EXISTS (
    SELECT 1 FROM public.profiles
    WHERE profiles.id = (SELECT auth.uid())
      AND profiles.role IN ('seller', 'admin')
      AND profiles.is_active = TRUE
));

GRANT SELECT, INSERT, UPDATE ON public.store_settings TO authenticated;

-- -----------------------------------------------------
-- 2. DELIVERY ZONES
-- -----------------------------------------------------

CREATE TABLE IF NOT EXISTS public.delivery_zones (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    name VARCHAR(100) NOT NULL,
    match_type VARCHAR(20) NOT NULL DEFAULT 'state',
    match_value VARCHAR(100) NOT NULL,
    charge_paise BIGINT NOT NULL DEFAULT 0,
    free_above_paise BIGINT,
    min_days SMALLINT NOT NULL DEFAULT 2,
    max_days SMALLINT NOT NULL DEFAULT 5,
    cod_available BOOLEAN NOT NULL DEFAULT FALSE,
    is_active BOOLEAN NOT NULL DEFAULT TRUE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),

    CONSTRAINT delivery_zones_name_check
        CHECK (length(trim(name)) > 0),
    CONSTRAINT delivery_zones_match_type_check
        CHECK (match_type IN ('state', 'city', 'pincode_prefix', 'pincode')),
    CONSTRAINT delivery_zones_match_value_check
        CHECK (length(trim(match_value)) > 0),
    CONSTRAINT delivery_zones_charge_check
        CHECK (charge_paise >= 0),
    CONSTRAINT delivery_zones_free_above_check
        CHECK (free_above_paise IS NULL OR free_above_paise > 0),
    CONSTRAINT delivery_zones_days_check
        CHECK (min_days >= 0 AND max_days >= min_days AND max_days <= 60),
    CONSTRAINT delivery_zones_unique_match
        UNIQUE (match_type, match_value)
);

ALTER TABLE public.delivery_zones ENABLE ROW LEVEL SECURITY;

DROP TRIGGER IF EXISTS set_updated_at ON public.delivery_zones;
CREATE TRIGGER set_updated_at
BEFORE UPDATE ON public.delivery_zones
FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- Checkout needs active zones to quote delivery.
DROP POLICY IF EXISTS "Anyone can view active delivery zones" ON public.delivery_zones;
CREATE POLICY "Anyone can view active delivery zones"
ON public.delivery_zones FOR SELECT TO anon, authenticated
USING (is_active = TRUE);

DROP POLICY IF EXISTS "Staff can view all delivery zones" ON public.delivery_zones;
CREATE POLICY "Staff can view all delivery zones"
ON public.delivery_zones FOR SELECT TO authenticated
USING (EXISTS (
    SELECT 1 FROM public.profiles
    WHERE profiles.id = (SELECT auth.uid())
      AND profiles.role IN ('seller', 'admin')
      AND profiles.is_active = TRUE
));

DROP POLICY IF EXISTS "Staff can create delivery zones" ON public.delivery_zones;
CREATE POLICY "Staff can create delivery zones"
ON public.delivery_zones FOR INSERT TO authenticated
WITH CHECK (EXISTS (
    SELECT 1 FROM public.profiles
    WHERE profiles.id = (SELECT auth.uid())
      AND profiles.role IN ('seller', 'admin')
      AND profiles.is_active = TRUE
));

DROP POLICY IF EXISTS "Staff can update delivery zones" ON public.delivery_zones;
CREATE POLICY "Staff can update delivery zones"
ON public.delivery_zones FOR UPDATE TO authenticated
USING (EXISTS (
    SELECT 1 FROM public.profiles
    WHERE profiles.id = (SELECT auth.uid())
      AND profiles.role IN ('seller', 'admin')
      AND profiles.is_active = TRUE
))
WITH CHECK (EXISTS (
    SELECT 1 FROM public.profiles
    WHERE profiles.id = (SELECT auth.uid())
      AND profiles.role IN ('seller', 'admin')
      AND profiles.is_active = TRUE
));

DROP POLICY IF EXISTS "Staff can delete delivery zones" ON public.delivery_zones;
CREATE POLICY "Staff can delete delivery zones"
ON public.delivery_zones FOR DELETE TO authenticated
USING (EXISTS (
    SELECT 1 FROM public.profiles
    WHERE profiles.id = (SELECT auth.uid())
      AND profiles.role IN ('seller', 'admin')
      AND profiles.is_active = TRUE
));

GRANT SELECT ON public.delivery_zones TO anon;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.delivery_zones TO authenticated;

-- -----------------------------------------------------
-- 3. BUSINESS EXPENSES
-- -----------------------------------------------------

CREATE TABLE IF NOT EXISTS public.business_expenses (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    category VARCHAR(50) NOT NULL,
    description VARCHAR(255) NOT NULL,
    amount_paise BIGINT NOT NULL,
    expense_date DATE NOT NULL DEFAULT CURRENT_DATE,
    payment_method VARCHAR(30),
    vendor VARCHAR(150),
    notes TEXT,
    created_by UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),

    CONSTRAINT business_expenses_category_check
        CHECK (length(trim(category)) > 0),
    CONSTRAINT business_expenses_description_check
        CHECK (length(trim(description)) > 0),
    CONSTRAINT business_expenses_amount_check
        CHECK (amount_paise > 0)
);

CREATE INDEX IF NOT EXISTS idx_business_expenses_date
ON public.business_expenses (expense_date DESC);

ALTER TABLE public.business_expenses ENABLE ROW LEVEL SECURITY;

DROP TRIGGER IF EXISTS set_updated_at ON public.business_expenses;
CREATE TRIGGER set_updated_at
BEFORE UPDATE ON public.business_expenses
FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

DROP POLICY IF EXISTS "Staff can manage business expenses" ON public.business_expenses;
CREATE POLICY "Staff can manage business expenses"
ON public.business_expenses FOR ALL TO authenticated
USING (EXISTS (
    SELECT 1 FROM public.profiles
    WHERE profiles.id = (SELECT auth.uid())
      AND profiles.role IN ('seller', 'admin')
      AND profiles.is_active = TRUE
))
WITH CHECK (EXISTS (
    SELECT 1 FROM public.profiles
    WHERE profiles.id = (SELECT auth.uid())
      AND profiles.role IN ('seller', 'admin')
      AND profiles.is_active = TRUE
));

GRANT SELECT, INSERT, UPDATE, DELETE ON public.business_expenses TO authenticated;

-- -----------------------------------------------------
-- 4. PRODUCT UNIT COST (for margins in Sales & Analytics)
-- -----------------------------------------------------

ALTER TABLE public.products
    ADD COLUMN IF NOT EXISTS cost_price_paise BIGINT,
    ADD COLUMN IF NOT EXISTS color VARCHAR(50),
    ADD COLUMN IF NOT EXISTS specifications JSONB NOT NULL DEFAULT '[]'::jsonb,
    ADD COLUMN IF NOT EXISTS warranty JSONB NOT NULL DEFAULT '{}'::jsonb;

ALTER TABLE public.products
    DROP CONSTRAINT IF EXISTS products_specifications_array,
    DROP CONSTRAINT IF EXISTS products_warranty_object;

ALTER TABLE public.products
    ADD CONSTRAINT products_specifications_array
        CHECK (jsonb_typeof(specifications) = 'array'),
    ADD CONSTRAINT products_warranty_object
        CHECK (jsonb_typeof(warranty) = 'object');

ALTER TABLE public.products
    DROP CONSTRAINT IF EXISTS products_cost_price_check;

ALTER TABLE public.products
    ADD CONSTRAINT products_cost_price_check
    CHECK (cost_price_paise IS NULL OR cost_price_paise >= 0);

-- -----------------------------------------------------
-- 5. ORDER MANAGEMENT BY STAFF
-- Staff may change only the fulfilment fields of an order;
-- amounts and payment status stay under server/payment control.
-- -----------------------------------------------------

DROP POLICY IF EXISTS "Staff can update order fulfilment" ON public.orders;
CREATE POLICY "Staff can update order fulfilment"
ON public.orders FOR UPDATE TO authenticated
USING (EXISTS (
    SELECT 1 FROM public.profiles
    WHERE profiles.id = (SELECT auth.uid())
      AND profiles.role IN ('seller', 'admin')
      AND profiles.is_active = TRUE
))
WITH CHECK (EXISTS (
    SELECT 1 FROM public.profiles
    WHERE profiles.id = (SELECT auth.uid())
      AND profiles.role IN ('seller', 'admin')
      AND profiles.is_active = TRUE
));

GRANT UPDATE (status, cancellation_reason, cancelled_at)
ON public.orders TO authenticated;

DROP POLICY IF EXISTS "Staff can add order status history" ON public.order_status_history;
CREATE POLICY "Staff can add order status history"
ON public.order_status_history FOR INSERT TO authenticated
WITH CHECK (
    changed_by = (SELECT auth.uid())
    AND EXISTS (
        SELECT 1 FROM public.profiles
        WHERE profiles.id = (SELECT auth.uid())
          AND profiles.role IN ('seller', 'admin')
          AND profiles.is_active = TRUE
    )
);

GRANT INSERT ON public.order_status_history TO authenticated;

DROP POLICY IF EXISTS "Staff can create shipments" ON public.shipments;
CREATE POLICY "Staff can create shipments"
ON public.shipments FOR INSERT TO authenticated
WITH CHECK (EXISTS (
    SELECT 1 FROM public.profiles
    WHERE profiles.id = (SELECT auth.uid())
      AND profiles.role IN ('seller', 'admin')
      AND profiles.is_active = TRUE
));

DROP POLICY IF EXISTS "Staff can update shipments" ON public.shipments;
CREATE POLICY "Staff can update shipments"
ON public.shipments FOR UPDATE TO authenticated
USING (EXISTS (
    SELECT 1 FROM public.profiles
    WHERE profiles.id = (SELECT auth.uid())
      AND profiles.role IN ('seller', 'admin')
      AND profiles.is_active = TRUE
))
WITH CHECK (EXISTS (
    SELECT 1 FROM public.profiles
    WHERE profiles.id = (SELECT auth.uid())
      AND profiles.role IN ('seller', 'admin')
      AND profiles.is_active = TRUE
));

GRANT INSERT, UPDATE ON public.shipments TO authenticated;
