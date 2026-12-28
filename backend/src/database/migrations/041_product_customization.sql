-- =====================================================
-- Migration: 041_product_customization
-- Purpose: Sell personalised products (e.g. a frame with the customer's photo).
--
-- 1. products.customization_fields: what the customer must provide, set by
--    the seller on the product form. A list of
--      { "id", "type": "text" | "image" | "video", "label", "help", "maxLength" }
--    It applies only while products.is_customizable is true. Existing
--    products have an empty list, so nothing changes for them.
-- 2. cart_items: the same product with two different photos is two lines.
--    The "one line per product" rule now covers plain lines only.
-- 3. A private bucket for the customers' files. Only the API (service role)
--    reads and writes it, and hands out short-lived links.
-- 4. An order line for such a product is refused without the customer's
--    details, whatever route the order came through.
--
-- Safe to run more than once.
-- =====================================================

ALTER TABLE public.products
    ADD COLUMN IF NOT EXISTS customization_fields JSONB NOT NULL DEFAULT '[]'::JSONB;

ALTER TABLE public.products
    DROP CONSTRAINT IF EXISTS products_customization_fields_array;

ALTER TABLE public.products
    ADD CONSTRAINT products_customization_fields_array
        CHECK (JSONB_TYPEOF(customization_fields) = 'array');


-- Plain lines stay unique; personalised lines may repeat a product.
DROP INDEX IF EXISTS public.idx_cart_items_unique_product;
CREATE UNIQUE INDEX idx_cart_items_unique_product
ON public.cart_items (cart_id, product_id)
WHERE material_id IS NULL AND customization = '{}'::JSONB;

DROP INDEX IF EXISTS public.idx_cart_items_unique_product_material;
CREATE UNIQUE INDEX idx_cart_items_unique_product_material
ON public.cart_items (cart_id, product_id, material_id)
WHERE material_id IS NOT NULL AND customization = '{}'::JSONB;


INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES (
    'customization-files',
    'customization-files',
    FALSE,
    26214400, -- 25 MB (videos); the API limits photos to 10 MB
    ARRAY['image/jpeg', 'image/png', 'image/webp', 'video/mp4', 'video/webm', 'video/quicktime']
)
ON CONFLICT (id) DO NOTHING;


CREATE OR REPLACE FUNCTION public.order_items_require_customization()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
    v_label TEXT;
BEGIN
    -- The first requested detail without a matching answer on this line.
    SELECT f.field ->> 'label' INTO v_label
    FROM public.products p
    CROSS JOIN LATERAL JSONB_ARRAY_ELEMENTS(p.customization_fields) AS f(field)
    WHERE p.id = NEW.product_id
      AND p.is_customizable
      AND NOT EXISTS (
          SELECT 1
          FROM JSONB_ARRAY_ELEMENTS(
              CASE WHEN JSONB_TYPEOF(NEW.customization -> 'items') = 'array'
                   THEN NEW.customization -> 'items' ELSE '[]'::JSONB END
          ) AS i(item)
          WHERE i.item ->> 'field_id' = f.field ->> 'id'
            AND i.item ->> 'type' = f.field ->> 'type'
            AND COALESCE(i.item ->> 'value', i.item ->> 'path', '') <> ''
      )
    LIMIT 1;

    IF FOUND THEN
        RAISE EXCEPTION '% needs "%". Remove it from your cart and add it again with your details.',
            NEW.product_name, v_label USING ERRCODE = 'P0001';
    END IF;

    RETURN NEW;
END;
$$;

REVOKE ALL ON FUNCTION public.order_items_require_customization() FROM PUBLIC, anon, authenticated;

DROP TRIGGER IF EXISTS order_items_require_customization ON public.order_items;
CREATE TRIGGER order_items_require_customization
BEFORE INSERT ON public.order_items
FOR EACH ROW
EXECUTE FUNCTION public.order_items_require_customization();
