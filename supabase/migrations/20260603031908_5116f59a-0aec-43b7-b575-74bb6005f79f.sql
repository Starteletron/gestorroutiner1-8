-- ====================================================================
-- 1) WaveERP: encrypt wave_password at rest
-- ====================================================================
ALTER TABLE public.waveerp_integrations
  ADD COLUMN IF NOT EXISTS wave_password_encrypted BYTEA;

-- Backfill encrypted values. Use a local search_path that includes extensions
-- so the existing encrypt_sensitive_text -> digest() call resolves.
DO $$
DECLARE
  rec RECORD;
  v_key TEXT;
BEGIN
  IF EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_schema = 'public'
      AND table_name = 'waveerp_integrations'
      AND column_name = 'wave_password'
  ) THEN
    SELECT key_value INTO v_key FROM public.encryption_keys WHERE key_name = 'master_encryption_key';

    FOR rec IN
      SELECT id, wave_password FROM public.waveerp_integrations
      WHERE wave_password IS NOT NULL
        AND wave_password <> ''
        AND wave_password_encrypted IS NULL
    LOOP
      UPDATE public.waveerp_integrations
        SET wave_password_encrypted = extensions.pgp_sym_encrypt(
              rec.wave_password,
              encode(extensions.digest((rec.id::text || v_key)::bytea, 'sha256'), 'hex')
            )
        WHERE id = rec.id;
    END LOOP;

    ALTER TABLE public.waveerp_integrations DROP COLUMN wave_password;
  END IF;
END $$;

-- Helper: check whether the caller may manage WaveERP credentials for a company
CREATE OR REPLACE FUNCTION public.can_manage_waveerp(_user_id uuid, _company_id uuid)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT
    public.is_admin(_user_id)
    OR public.is_internal_user(_user_id)
    OR public.is_member_of_company_or_parent(_user_id, _company_id)
$$;

CREATE OR REPLACE FUNCTION public.set_waveerp_password(p_company_id uuid, p_password text)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_id uuid;
BEGIN
  IF auth.uid() IS NULL THEN RAISE EXCEPTION 'Not authenticated'; END IF;
  IF NOT public.can_manage_waveerp(auth.uid(), p_company_id) THEN RAISE EXCEPTION 'Access denied'; END IF;

  SELECT id INTO v_id FROM public.waveerp_integrations WHERE company_id = p_company_id;
  IF v_id IS NULL THEN RAISE EXCEPTION 'WaveERP integration not found for company'; END IF;

  UPDATE public.waveerp_integrations
    SET wave_password_encrypted = CASE
          WHEN p_password IS NULL OR p_password = '' THEN NULL
          ELSE public.encrypt_sensitive_text(p_password, v_id)
        END,
        updated_at = now()
    WHERE id = v_id;
END;
$$;

CREATE OR REPLACE FUNCTION public.get_waveerp_password(p_company_id uuid)
RETURNS text
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_id uuid;
  v_enc BYTEA;
BEGIN
  IF auth.uid() IS NULL THEN RAISE EXCEPTION 'Not authenticated'; END IF;
  IF NOT public.can_manage_waveerp(auth.uid(), p_company_id) THEN RAISE EXCEPTION 'Access denied'; END IF;

  SELECT id, wave_password_encrypted INTO v_id, v_enc
    FROM public.waveerp_integrations
    WHERE company_id = p_company_id;

  IF v_enc IS NULL THEN RETURN NULL; END IF;

  RETURN public.decrypt_sensitive_text(v_enc, v_id);
END;
$$;

REVOKE ALL ON FUNCTION public.set_waveerp_password(uuid, text) FROM public, anon;
REVOKE ALL ON FUNCTION public.get_waveerp_password(uuid) FROM public, anon;
GRANT EXECUTE ON FUNCTION public.set_waveerp_password(uuid, text) TO authenticated;
GRANT EXECUTE ON FUNCTION public.get_waveerp_password(uuid) TO authenticated;

-- ====================================================================
-- 2) Realtime: require authentication to subscribe to any channel
-- ====================================================================
ALTER TABLE realtime.messages ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Authenticated users can read realtime messages" ON realtime.messages;
CREATE POLICY "Authenticated users can read realtime messages"
ON realtime.messages
FOR SELECT
TO authenticated
USING (true);

DROP POLICY IF EXISTS "Authenticated users can send realtime messages" ON realtime.messages;
CREATE POLICY "Authenticated users can send realtime messages"
ON realtime.messages
FOR INSERT
TO authenticated
WITH CHECK (true);