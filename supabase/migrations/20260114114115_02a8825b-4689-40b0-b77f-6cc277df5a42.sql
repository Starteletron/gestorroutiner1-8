-- Fix linter: RLS enabled but no policy on encryption_keys
-- This table stores sensitive secrets and must not be directly accessible from the app.

ALTER TABLE public.encryption_keys ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "No direct access to encryption_keys" ON public.encryption_keys;

CREATE POLICY "No direct access to encryption_keys"
ON public.encryption_keys
FOR ALL
USING (false)
WITH CHECK (false);