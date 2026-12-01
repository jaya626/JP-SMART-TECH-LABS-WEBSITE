
-- ==========================================
-- Migration 020: Service Requests
-- ==========================================

CREATE TABLE public.service_requests (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),

    request_number VARCHAR(30) NOT NULL UNIQUE,

    user_id UUID NOT NULL
        REFERENCES public.profiles(id) ON DELETE RESTRICT,

    service_id UUID
        REFERENCES public.services(id) ON DELETE SET NULL,

    title VARCHAR(200) NOT NULL,

    description TEXT NOT NULL,

    requirements JSONB NOT NULL DEFAULT '{}'::JSONB,

    -- Reference to a private Supabase Storage object
    attachment_path TEXT,

    estimated_budget_paise BIGINT,

    quoted_price_paise BIGINT,

    status VARCHAR(30) NOT NULL DEFAULT 'submitted',

    assigned_to UUID
        REFERENCES public.profiles(id) ON DELETE SET NULL,

    seller_notes TEXT,

    rejection_reason TEXT,

    submitted_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),

    quoted_at TIMESTAMPTZ,

    completed_at TIMESTAMPTZ,

    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),

    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),

    CONSTRAINT service_requests_title_check
        CHECK (LENGTH(TRIM(title)) > 0),

    CONSTRAINT service_requests_description_check
        CHECK (LENGTH(TRIM(description)) > 0),

    CONSTRAINT service_requests_budget_check
        CHECK (
            estimated_budget_paise IS NULL
            OR estimated_budget_paise >= 0
        ),

    CONSTRAINT service_requests_quoted_price_check
        CHECK (
            quoted_price_paise IS NULL
            OR quoted_price_paise >= 0
        ),

    CONSTRAINT service_requests_status_check
        CHECK (
            status IN (
                'submitted',
                'under_review',
                'quoted',
                'approved',
                'in_progress',
                'completed',
                'rejected',
                'cancelled'
            )
        ),

    CONSTRAINT service_requests_requirements_check
        CHECK (jsonb_typeof(requirements) = 'object')
);

-- ==========================================
-- Indexes
-- ==========================================

CREATE INDEX idx_service_requests_user_id
ON public.service_requests(user_id);

CREATE INDEX idx_service_requests_service_id
ON public.service_requests(service_id);

CREATE INDEX idx_service_requests_status
ON public.service_requests(status);

CREATE INDEX idx_service_requests_created_at
ON public.service_requests(created_at DESC);

CREATE INDEX idx_service_requests_assigned_to
ON public.service_requests(assigned_to)
WHERE assigned_to IS NOT NULL;

-- ==========================================
-- Row Level Security
-- ==========================================

ALTER TABLE public.service_requests ENABLE ROW LEVEL SECURITY;

-- Customers can view their own service requests
CREATE POLICY "Customers can view own service requests"
ON public.service_requests
FOR SELECT
TO authenticated
USING (
    user_id = (SELECT auth.uid())
    AND EXISTS (
        SELECT 1
        FROM public.profiles
        WHERE profiles.id = (SELECT auth.uid())
          AND profiles.role = 'customer'
          AND profiles.is_active = TRUE
    )
);

-- Customers can submit their own service requests
CREATE POLICY "Customers can create own service requests"
ON public.service_requests
FOR INSERT
TO authenticated
WITH CHECK (
    user_id = (SELECT auth.uid())
    AND EXISTS (
        SELECT 1
        FROM public.profiles
        WHERE profiles.id = (SELECT auth.uid())
          AND profiles.role = 'customer'
          AND profiles.is_active = TRUE
    )
);

-- Active sellers and admins can view all service requests
CREATE POLICY "Staff can view all service requests"
ON public.service_requests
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

-- Active sellers and admins can update service requests
CREATE POLICY "Staff can update service requests"
ON public.service_requests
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

-- Database privileges
GRANT SELECT, INSERT ON public.service_requests TO authenticated;
GRANT UPDATE ON public.service_requests TO authenticated;
