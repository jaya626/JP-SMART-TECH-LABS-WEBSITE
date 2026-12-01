
-- ==========================================
-- Migration 025: Shipments
-- ==========================================

CREATE TABLE public.shipments (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),

    shipment_number VARCHAR(40) NOT NULL UNIQUE,

    order_id UUID NOT NULL
        REFERENCES public.orders(id) ON DELETE RESTRICT,

    courier_provider VARCHAR(50) NOT NULL DEFAULT 'shadowfax',

    courier_shipment_id VARCHAR(150),

    tracking_number VARCHAR(150),

    awb_number VARCHAR(100),

    shipment_status VARCHAR(30) NOT NULL DEFAULT 'pending',

    shipping_cost_paise BIGINT NOT NULL DEFAULT 0,

    courier_metadata JSONB NOT NULL DEFAULT '{}'::JSONB,

    label_storage_path TEXT,

    pickup_at TIMESTAMPTZ,

    shipped_at TIMESTAMPTZ,

    estimated_delivery_at TIMESTAMPTZ,

    delivered_at TIMESTAMPTZ,

    failed_at TIMESTAMPTZ,

    failure_reason TEXT,

    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),

    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),

    CONSTRAINT shipments_provider_check
        CHECK (
            courier_provider IN ('shadowfax', 'other')
        ),

    CONSTRAINT shipments_status_check
        CHECK (
            shipment_status IN (
                'pending',
                'pickup_scheduled',
                'picked_up',
                'in_transit',
                'out_for_delivery',
                'delivered',
                'delivery_failed',
                'returned',
                'cancelled'
            )
        ),

    CONSTRAINT shipments_cost_check
        CHECK (shipping_cost_paise >= 0),

    CONSTRAINT shipments_metadata_check
        CHECK (jsonb_typeof(courier_metadata) = 'object')
);

-- ==========================================
-- Indexes
-- ==========================================

CREATE INDEX idx_shipments_order_id
ON public.shipments(order_id);

CREATE INDEX idx_shipments_status
ON public.shipments(shipment_status);

CREATE INDEX idx_shipments_tracking_number
ON public.shipments(tracking_number)
WHERE tracking_number IS NOT NULL;

CREATE INDEX idx_shipments_created_at
ON public.shipments(created_at DESC);

-- Ensure courier shipment IDs are unique when provided
CREATE UNIQUE INDEX idx_shipments_courier_shipment_id
ON public.shipments(courier_provider, courier_shipment_id)
WHERE courier_shipment_id IS NOT NULL;

-- ==========================================
-- Row Level Security
-- ==========================================

ALTER TABLE public.shipments ENABLE ROW LEVEL SECURITY;

-- Customers can view shipments belonging to their own orders
CREATE POLICY "Customers can view own shipments"
ON public.shipments
FOR SELECT
TO authenticated
USING (
    EXISTS (
        SELECT 1
        FROM public.orders
        WHERE orders.id = shipments.order_id
          AND orders.user_id = (SELECT auth.uid())
    )
    AND EXISTS (
        SELECT 1
        FROM public.profiles
        WHERE profiles.id = (SELECT auth.uid())
          AND profiles.role = 'customer'
          AND profiles.is_active = TRUE
    )
);

-- Active sellers and admins can view all shipments
CREATE POLICY "Staff can view all shipments"
ON public.shipments
FOR SELECT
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

-- Shipment creation and updates are restricted to trusted backend operations.
GRANT SELECT ON public.shipments TO authenticated;
