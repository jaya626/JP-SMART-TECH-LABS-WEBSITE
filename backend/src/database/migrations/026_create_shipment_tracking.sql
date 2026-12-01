
-- ==========================================
-- Migration 026: Shipment Tracking
-- ==========================================

CREATE TABLE public.shipment_tracking (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),

    shipment_id UUID NOT NULL
        REFERENCES public.shipments(id) ON DELETE RESTRICT,

    tracking_status VARCHAR(40) NOT NULL,

    event_description TEXT NOT NULL,

    location VARCHAR(200),

    event_time TIMESTAMPTZ NOT NULL,

    courier_event_id VARCHAR(150),

    courier_metadata JSONB NOT NULL DEFAULT '{}'::JSONB,

    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),

    CONSTRAINT shipment_tracking_status_check
        CHECK (
            tracking_status IN (
                'pending',
                'pickup_scheduled',
                'picked_up',
                'in_transit',
                'out_for_delivery',
                'delivered',
                'delivery_failed',
                'returned',
                'cancelled',
                'exception'
            )
        ),

    CONSTRAINT shipment_tracking_description_check
        CHECK (LENGTH(TRIM(event_description)) > 0),

    CONSTRAINT shipment_tracking_metadata_check
        CHECK (jsonb_typeof(courier_metadata) = 'object')
);

-- ==========================================
-- Indexes
-- ==========================================

CREATE INDEX idx_shipment_tracking_shipment_id
ON public.shipment_tracking(shipment_id);

CREATE INDEX idx_shipment_tracking_event_time
ON public.shipment_tracking(shipment_id, event_time DESC);

-- Prevent duplicate courier events when an event ID is supplied
CREATE UNIQUE INDEX idx_shipment_tracking_courier_event
ON public.shipment_tracking(shipment_id, courier_event_id)
WHERE courier_event_id IS NOT NULL;

-- ==========================================
-- Row Level Security
-- ==========================================

ALTER TABLE public.shipment_tracking ENABLE ROW LEVEL SECURITY;

-- Customers can view tracking events for their own shipments
CREATE POLICY "Customers can view own shipment tracking"
ON public.shipment_tracking
FOR SELECT
TO authenticated
USING (
    EXISTS (
        SELECT 1
        FROM public.shipments
        JOIN public.orders
          ON orders.id = shipments.order_id
        WHERE shipments.id = shipment_tracking.shipment_id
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

-- Active sellers and admins can view all tracking events
CREATE POLICY "Staff can view all shipment tracking"
ON public.shipment_tracking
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

-- Tracking events are inserted only by trusted backend operations.
GRANT SELECT ON public.shipment_tracking TO authenticated;
