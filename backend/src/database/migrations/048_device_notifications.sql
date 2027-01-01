-- ==========================================
-- 048: DEVICE (PUSH) NOTIFICATIONS
--
-- push_keys: the one key pair this store signs its push messages with. The
--   API creates it the first time it is needed.
-- push_subscriptions: the phones and computers where a seller switched
--   notifications on.
--
-- Only the API (service role) can use these tables.
-- Run after 047. Safe to run more than once. Changes no existing data.
-- ==========================================

CREATE TABLE IF NOT EXISTS public.push_keys (
    id SMALLINT PRIMARY KEY DEFAULT 1 CHECK (id = 1),
    public_key TEXT NOT NULL,
    private_key TEXT NOT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.push_subscriptions (
    endpoint TEXT PRIMARY KEY CHECK (length(endpoint) <= 2000),
    user_id UUID NOT NULL REFERENCES public.profiles (id) ON DELETE CASCADE,
    p256dh TEXT NOT NULL,
    auth TEXT NOT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS push_subscriptions_user_idx
    ON public.push_subscriptions (user_id);

-- No policies: signed-in users and visitors can't read or change them.
ALTER TABLE public.push_keys ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.push_subscriptions ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON public.push_keys, public.push_subscriptions FROM PUBLIC, anon, authenticated;
GRANT SELECT, INSERT ON public.push_keys TO service_role;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.push_subscriptions TO service_role;
