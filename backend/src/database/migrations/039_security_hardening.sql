-- =====================================================
-- Migration: 039_security_hardening
-- Purpose: Small hardening items from the December 2026 site audit.
--
-- 1. product-images is a public bucket but accepted any file type. The API
--    only uploads JPEG, PNG and WebP; the bucket now refuses anything else
--    (an HTML or SVG file in a public bucket could carry a script).
--    Existing files are not touched.
-- 2. cart_items(product_id, material_id) is a foreign key without an index
--    (Supabase performance advisor). Adds the covering index.
--
-- Safe to run more than once.
-- =====================================================

UPDATE storage.buckets
SET allowed_mime_types = ARRAY['image/jpeg', 'image/png', 'image/webp']
WHERE id = 'product-images';

CREATE INDEX IF NOT EXISTS idx_cart_items_product_material
    ON public.cart_items (product_id, material_id);
