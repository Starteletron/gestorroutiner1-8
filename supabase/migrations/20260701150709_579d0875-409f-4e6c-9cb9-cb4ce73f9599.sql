
ALTER TABLE public.companies
  ADD COLUMN IF NOT EXISTS spedy_company_api_key_encrypted BYTEA;

CREATE OR REPLACE FUNCTION public.set_company_spedy_company_api_key(p_company_id uuid, p_api_key text)
RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public
AS $$
BEGIN
  IF auth.uid() IS NOT NULL AND NOT public.can_manage_company_fiscal(auth.uid(), p_company_id) THEN
    RAISE EXCEPTION 'Access denied';
  END IF;

  UPDATE public.companies
     SET spedy_company_api_key_encrypted = CASE
           WHEN p_api_key IS NULL OR p_api_key = '' THEN NULL
           ELSE public.encrypt_sensitive_text(p_api_key, p_company_id)
         END,
         updated_at = now()
   WHERE id = p_company_id;
END;
$$;

CREATE OR REPLACE FUNCTION public.get_company_spedy_company_api_key(p_company_id uuid)
RETURNS text
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public
AS $$
DECLARE
  v_enc BYTEA;
BEGIN
  IF auth.uid() IS NOT NULL AND NOT public.can_manage_company_fiscal(auth.uid(), p_company_id) THEN
    RAISE EXCEPTION 'Access denied';
  END IF;

  SELECT spedy_company_api_key_encrypted INTO v_enc FROM public.companies WHERE id = p_company_id;
  IF v_enc IS NULL THEN RETURN NULL; END IF;
  RETURN public.decrypt_sensitive_text(v_enc, p_company_id);
END;
$$;

GRANT EXECUTE ON FUNCTION public.set_company_spedy_company_api_key(uuid, text) TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.get_company_spedy_company_api_key(uuid) TO authenticated, service_role;
