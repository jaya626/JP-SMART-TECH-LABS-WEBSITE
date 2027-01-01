-- ==========================================
-- 047: SELLER NOTIFICATIONS
--
-- Lets the API save website notifications for sellers (orders, inbox,
-- inventory, custom studio) in the notifications table of migration 022,
-- and read stock levels after an order to warn about low stock.
--
-- Run after 046. Safe to run more than once. Changes no existing data.
-- ==========================================

ALTER TABLE public.notifications
    DROP CONSTRAINT IF EXISTS notifications_type_check;

ALTER TABLE public.notifications
    ADD CONSTRAINT notifications_type_check
    CHECK (
        notification_type IN (
            'order_placed',
            'order_confirmed',
            'order_shipped',
            'order_delivered',
            'order_cancelled',
            'payment_success',
            'payment_failed',
            'refund_processed',
            'service_request_submitted',
            'service_request_updated',
            'new_order_received',
            'general',
            'seller_orders',
            'seller_inbox',
            'seller_inventory',
            'seller_custom'
        )
    );

-- Only the API (service role) creates notifications. Sellers read and mark
-- their own through the policies of migration 022.
GRANT INSERT ON public.notifications TO service_role;

-- Low stock check after an order.
GRANT SELECT ON public.inventory, public.order_items TO service_role;
