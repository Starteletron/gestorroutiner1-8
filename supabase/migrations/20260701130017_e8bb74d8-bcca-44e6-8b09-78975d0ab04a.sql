
-- 1) Campos em companies
ALTER TABLE public.companies
  ADD COLUMN IF NOT EXISTS spedy_company_id TEXT,
  ADD COLUMN IF NOT EXISTS spedy_environment TEXT NOT NULL DEFAULT 'sandbox',
  ADD COLUMN IF NOT EXISTS spedy_connected BOOLEAN NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS spedy_api_url TEXT,
  ADD COLUMN IF NOT EXISTS spedy_last_sync_at TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS spedy_api_key_encrypted BYTEA,
  ADD COLUMN IF NOT EXISTS certificate_status TEXT NOT NULL DEFAULT 'nao_enviado',
  ADD COLUMN IF NOT EXISTS certificate_type TEXT DEFAULT 'A1',
  ADD COLUMN IF NOT EXISTS certificate_valid_until DATE,
  ADD COLUMN IF NOT EXISTS certificate_holder_name TEXT,
  ADD COLUMN IF NOT EXISTS certificate_document TEXT,
  ADD COLUMN IF NOT EXISTS certificate_uploaded_at TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS certificate_last_validation_at TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS certificate_message TEXT,
  ADD COLUMN IF NOT EXISTS certificate_storage_path TEXT,
  ADD COLUMN IF NOT EXISTS certificate_password_encrypted BYTEA,
  ADD COLUMN IF NOT EXISTS fiscal_ready_to_issue BOOLEAN NOT NULL DEFAULT false;

-- 2) Tabela de logs fiscais
CREATE TABLE IF NOT EXISTS public.company_fiscal_logs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id UUID NOT NULL REFERENCES public.companies(id) ON DELETE CASCADE,
  action TEXT NOT NULL,
  status TEXT NOT NULL,
  request_payload JSONB,
  response_payload JSONB,
  error_message TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  created_by UUID
);

CREATE INDEX IF NOT EXISTS idx_company_fiscal_logs_company ON public.company_fiscal_logs(company_id, created_at DESC);

GRANT SELECT, INSERT ON public.company_fiscal_logs TO authenticated;
GRANT ALL ON public.company_fiscal_logs TO service_role;

ALTER TABLE public.company_fiscal_logs ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Fiscal logs viewable by company members/admins"
  ON public.company_fiscal_logs FOR SELECT TO authenticated
  USING (
    public.is_admin(auth.uid())
    OR public.is_internal_user(auth.uid())
    OR public.is_member_of_company_or_parent(auth.uid(), company_id)
  );

CREATE POLICY "Fiscal logs insertable by authorized users"
  ON public.company_fiscal_logs FOR INSERT TO authenticated
  WITH CHECK (
    public.is_admin(auth.uid())
    OR public.is_internal_user(auth.uid())
    OR public.is_member_of_company_or_parent(auth.uid(), company_id)
  );

-- 3) Helper de autorização para configuração fiscal da empresa
CREATE OR REPLACE FUNCTION public.can_manage_company_fiscal(_user_id uuid, _company_id uuid)
RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public
AS $$
  SELECT
    public.is_admin(_user_id)
    OR public.is_internal_user(_user_id)
    OR public.is_member_of_company_or_parent(_user_id, _company_id)
$$;

-- 4) RPCs para criptografar/descriptografar chave da Spedy e senha do certificado
CREATE OR REPLACE FUNCTION public.set_company_spedy_api_key(p_company_id uuid, p_api_key text)
RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public
AS $$
BEGIN
  IF auth.uid() IS NULL THEN RAISE EXCEPTION 'Not authenticated'; END IF;
  IF NOT public.can_manage_company_fiscal(auth.uid(), p_company_id) THEN
    RAISE EXCEPTION 'Access denied';
  END IF;

  UPDATE public.companies
     SET spedy_api_key_encrypted = CASE
           WHEN p_api_key IS NULL OR p_api_key = '' THEN NULL
           ELSE public.encrypt_sensitive_text(p_api_key, p_company_id)
         END,
         updated_at = now()
   WHERE id = p_company_id;
END;
$$;

CREATE OR REPLACE FUNCTION public.get_company_spedy_api_key(p_company_id uuid)
RETURNS text
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public
AS $$
DECLARE
  v_enc BYTEA;
BEGIN
  IF auth.uid() IS NULL THEN RAISE EXCEPTION 'Not authenticated'; END IF;
  IF NOT public.can_manage_company_fiscal(auth.uid(), p_company_id) THEN
    RAISE EXCEPTION 'Access denied';
  END IF;

  SELECT spedy_api_key_encrypted INTO v_enc FROM public.companies WHERE id = p_company_id;
  IF v_enc IS NULL THEN RETURN NULL; END IF;
  RETURN public.decrypt_sensitive_text(v_enc, p_company_id);
END;
$$;

CREATE OR REPLACE FUNCTION public.set_company_certificate_password(p_company_id uuid, p_password text)
RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public
AS $$
BEGIN
  IF auth.uid() IS NULL THEN RAISE EXCEPTION 'Not authenticated'; END IF;
  IF NOT public.can_manage_company_fiscal(auth.uid(), p_company_id) THEN
    RAISE EXCEPTION 'Access denied';
  END IF;

  UPDATE public.companies
     SET certificate_password_encrypted = CASE
           WHEN p_password IS NULL OR p_password = '' THEN NULL
           ELSE public.encrypt_sensitive_text(p_password, p_company_id)
         END,
         updated_at = now()
   WHERE id = p_company_id;
END;
$$;

CREATE OR REPLACE FUNCTION public.get_company_certificate_password(p_company_id uuid)
RETURNS text
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public
AS $$
DECLARE
  v_enc BYTEA;
BEGIN
  IF auth.uid() IS NULL THEN RAISE EXCEPTION 'Not authenticated'; END IF;
  IF NOT public.can_manage_company_fiscal(auth.uid(), p_company_id) THEN
    RAISE EXCEPTION 'Access denied';
  END IF;

  SELECT certificate_password_encrypted INTO v_enc FROM public.companies WHERE id = p_company_id;
  IF v_enc IS NULL THEN RETURN NULL; END IF;
  RETURN public.decrypt_sensitive_text(v_enc, p_company_id);
END;
$$;

-- 5) Storage RLS para bucket privado 'company-certificates'
-- Convenção de caminho: <company_id>/<filename>
DROP POLICY IF EXISTS "Company certs read" ON storage.objects;
CREATE POLICY "Company certs read"
  ON storage.objects FOR SELECT TO authenticated
  USING (
    bucket_id = 'company-certificates'
    AND public.can_manage_company_fiscal(
      auth.uid(),
      NULLIF((storage.foldername(name))[1], '')::uuid
    )
  );

DROP POLICY IF EXISTS "Company certs insert" ON storage.objects;
CREATE POLICY "Company certs insert"
  ON storage.objects FOR INSERT TO authenticated
  WITH CHECK (
    bucket_id = 'company-certificates'
    AND public.can_manage_company_fiscal(
      auth.uid(),
      NULLIF((storage.foldername(name))[1], '')::uuid
    )
  );

DROP POLICY IF EXISTS "Company certs update" ON storage.objects;
CREATE POLICY "Company certs update"
  ON storage.objects FOR UPDATE TO authenticated
  USING (
    bucket_id = 'company-certificates'
    AND public.can_manage_company_fiscal(
      auth.uid(),
      NULLIF((storage.foldername(name))[1], '')::uuid
    )
  );

DROP POLICY IF EXISTS "Company certs delete" ON storage.objects;
CREATE POLICY "Company certs delete"
  ON storage.objects FOR DELETE TO authenticated
  USING (
    bucket_id = 'company-certificates'
    AND public.can_manage_company_fiscal(
      auth.uid(),
      NULLIF((storage.foldername(name))[1], '')::uuid
    )
  );
