-- =====================================================
-- Migration: 038_inbox_request_sources
-- Purpose: Quote and bulk order requests also reach the seller inbox.
--
-- When a customer sends a custom print quote or a bulk order enquiry, the
-- backend stores the request in service_requests (Custom Studio) and also
-- files a message in contact_messages so it shows up in Seller > Inbox.
--
--   source              'contact' (contact page), 'quote' or 'bulk'
--   service_request_id  the request in Custom Studio, for quote/bulk
--
-- The backend still works before this migration: it then files the inbox
-- message without these two columns (the subject says what it is).
-- Safe to run more than once.
-- =====================================================

ALTER TABLE public.contact_messages
    ADD COLUMN IF NOT EXISTS source VARCHAR(20) NOT NULL DEFAULT 'contact';

ALTER TABLE public.contact_messages
    ADD COLUMN IF NOT EXISTS service_request_id UUID
        REFERENCES public.service_requests(id) ON DELETE SET NULL;

ALTER TABLE public.contact_messages DROP CONSTRAINT IF EXISTS contact_messages_source_check;
ALTER TABLE public.contact_messages
    ADD CONSTRAINT contact_messages_source_check CHECK (source IN ('contact', 'quote', 'bulk'));

CREATE INDEX IF NOT EXISTS idx_contact_messages_service_request_id
    ON public.contact_messages (service_request_id)
    WHERE service_request_id IS NOT NULL;
