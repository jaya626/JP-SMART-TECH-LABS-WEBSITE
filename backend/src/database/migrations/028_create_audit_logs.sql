-- Migration 028: Create Audit Logs

CREATE TABLE public.audit_logs (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),

    actor_id UUID
        REFERENCES public.profiles(id) ON DELETE SET NULL,

    action VARCHAR(100) NOT NULL,
    entity_type VARCHAR(100) NOT NULL,
    entity_id UUID,

    description TEXT,

    old_values JSONB,
    new_values JSONB,
    metadata JSONB NOT NULL DEFAULT '{}'::JSONB,

    ip_address INET,
    user_agent TEXT,

    severity VARCHAR(20) NOT NULL DEFAULT 'info'
        CHECK (severity IN ('info', 'warning', 'critical')),

    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),

    CONSTRAINT audit_logs_action_not_empty
        CHECK (length(trim(action)) > 0),

    CONSTRAINT audit_logs_entity_type_not_empty
        CHECK (length(trim(entity_type)) > 0),

    CONSTRAINT audit_logs_metadata_object
        CHECK (jsonb_typeof(metadata) = 'object'),

    CONSTRAINT audit_logs_old_values_object
        CHECK (
            old_values IS NULL
            OR jsonb_typeof(old_values) = 'object'
        ),

    CONSTRAINT audit_logs_new_values_object
        CHECK (
            new_values IS NULL
            OR jsonb_typeof(new_values) = 'object'
        )
);

-- Indexes
CREATE INDEX idx_audit_logs_actor_id
    ON public.audit_logs(actor_id);

CREATE INDEX idx_audit_logs_entity
    ON public.audit_logs(entity_type, entity_id);

CREATE INDEX idx_audit_logs_action
    ON public.audit_logs(action);

CREATE INDEX idx_audit_logs_created_at
    ON public.audit_logs(created_at DESC);

CREATE INDEX idx_audit_logs_severity
    ON public.audit_logs(severity)
    WHERE severity IN ('warning', 'critical');

-- Enable Row Level Security
ALTER TABLE public.audit_logs ENABLE ROW LEVEL SECURITY;

-- Only active admins can read audit logs
CREATE POLICY "Admins can view audit logs"
ON public.audit_logs
FOR SELECT
TO authenticated
USING (
    EXISTS (
        SELECT 1
        FROM public.profiles
        WHERE profiles.id = (SELECT auth.uid())
          AND profiles.role = 'admin'
          AND profiles.is_active = TRUE
    )
);

-- No direct INSERT, UPDATE or DELETE policies.
-- Audit log creation will be performed by trusted backend services.

GRANT SELECT ON public.audit_logs TO authenticated;

-- Explicitly remove mutation privileges from client roles
REVOKE INSERT, UPDATE, DELETE, TRUNCATE
ON public.audit_logs
FROM anon, authenticated;