
-- ==========================================
-- Migration 021: Contact Messages
-- ==========================================

CREATE TABLE public.contact_messages (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),

    user_id UUID
        REFERENCES public.profiles(id) ON DELETE SET NULL,

    name VARCHAR(120) NOT NULL,

    email VARCHAR(255) NOT NULL,

    phone VARCHAR(20),

    subject VARCHAR(200) NOT NULL,

    message TEXT NOT NULL,

    status VARCHAR(20) NOT NULL DEFAULT 'new',

    assigned_to UUID
        REFERENCES public.profiles(id) ON DELETE SET NULL,

    admin_notes TEXT,

    responded_at TIMESTAMPTZ,

    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),

    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),

    CONSTRAINT contact_messages_name_check
        CHECK (LENGTH(TRIM(name)) > 0),

    CONSTRAINT contact_messages_email_check
        CHECK (
            email = LOWER(TRIM(email))
            AND email ~* '^[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}$'
        ),

    CONSTRAINT contact_messages_subject_check
        CHECK (LENGTH(TRIM(subject)) > 0),

    CONSTRAINT contact_messages_message_check
        CHECK (LENGTH(TRIM(message)) > 0),

    CONSTRAINT contact_messages_status_check
        CHECK (
            status IN (
                'new',
                'in_progress',
                'responded',
                'closed',
                'spam'
            )
        )
);

-- ==========================================
-- Indexes
-- ==========================================

CREATE INDEX idx_contact_messages_status
ON public.contact_messages(status);

CREATE INDEX idx_contact_messages_created_at
ON public.contact_messages(created_at DESC);

CREATE INDEX idx_contact_messages_email
ON public.contact_messages(email);

CREATE INDEX idx_contact_messages_assigned_to
ON public.contact_messages(assigned_to)
WHERE assigned_to IS NOT NULL;

-- ==========================================
-- Row Level Security
-- ==========================================

ALTER TABLE public.contact_messages ENABLE ROW LEVEL SECURITY;

-- Active sellers and admins can view contact messages
CREATE POLICY "Staff can view contact messages"
ON public.contact_messages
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

-- Active sellers and admins can update contact messages
CREATE POLICY "Staff can update contact messages"
ON public.contact_messages
FOR UPDATE
TO authenticated
USING (
    EXISTS (
        SELECT 1
        FROM public.profiles
        WHERE profiles.id = (SELECT auth.uid())
          AND profiles.role IN ('seller', 'admin')
          AND profiles.is_active = TRUE
    )
)
WITH CHECK (
    EXISTS (
        SELECT 1
        FROM public.profiles
        WHERE profiles.id = (SELECT auth.uid())
          AND profiles.role IN ('seller', 'admin')
          AND profiles.is_active = TRUE
    )
);

-- No public SELECT or INSERT privileges.
-- Public submissions will be handled by a rate-limited backend API.
GRANT SELECT, UPDATE ON public.contact_messages TO authenticated;
