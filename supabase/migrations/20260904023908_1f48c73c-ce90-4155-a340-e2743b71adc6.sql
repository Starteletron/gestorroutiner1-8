ALTER TABLE public.companies
  ADD COLUMN IF NOT EXISTS spedy_api_key_sandbox_encrypted bytea,
  ADD COLUMN IF NOT EXISTS spedy_api_key_production_encrypted bytea;

CREATE OR REPLACE FUNCTION public.set_company_spedy_api_key_env(p_company_id uuid, p_api_key text, p_environment text)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $function$
BEGIN
  IF auth.uid() IS NOT NULL AND NOT public.can_manage_company_fiscal(auth.uid(), p_company_id) THEN
    RAISE EXCEPTION 'Access denied';
  END IF;
  IF p_environment = 'production' THEN
    UPDATE public.companies
      SET spedy_api_key_production_encrypted = public.encrypt_sensitive_text(p_api_key, p_company_id)
      WHERE id = p_company_id;
  ELSE
    UPDATE public.companies
      SET spedy_api_key_sandbox_encrypted = public.encrypt_sensitive_text(p_api_key, p_company_id)
      WHERE id = p_company_id;
  END IF;
END;
$function$;

CREATE OR REPLACE FUNCTION public.get_company_spedy_api_key_env(p_company_id uuid, p_environment text)
RETURNS text
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $function$
DECLARE
  v_enc bytea;
BEGIN
  IF auth.uid() IS NOT NULL AND NOT public.can_manage_company_fiscal(auth.uid(), p_company_id) THEN
    RAISE EXCEPTION 'Access denied';
  END IF;
  IF p_environment = 'production' THEN
    SELECT spedy_api_key_production_encrypted INTO v_enc FROM public.companies WHERE id = p_company_id;
  ELSE
    SELECT spedy_api_key_sandbox_encrypted INTO v_enc FROM public.companies WHERE id = p_company_id;
  END IF;
  IF v_enc IS NULL THEN RETURN NULL; END IF;
  RETURN public.decrypt_sensitive_text(v_enc, p_company_id);
END;
$function$;

GRANT EXECUTE ON FUNCTION public.set_company_spedy_api_key_env(uuid, text, text) TO authenticated;
GRANT EXECUTE ON FUNCTION public.set_company_spedy_api_key_env(uuid, text, text) TO service_role;
GRANT EXECUTE ON FUNCTION public.get_company_spedy_api_key_env(uuid, text) TO authenticated;
GRANT EXECUTE ON FUNCTION public.get_company_spedy_api_key_env(uuid, text) TO service_role;