ALTER TABLE public.companies
  ADD COLUMN IF NOT EXISTS spedy_company_api_key_sandbox_encrypted BYTEA,
  ADD COLUMN IF NOT EXISTS spedy_company_api_key_production_encrypted BYTEA;

UPDATE public.companies
   SET spedy_company_api_key_production_encrypted = spedy_company_api_key_encrypted
 WHERE spedy_company_api_key_encrypted IS NOT NULL
   AND spedy_company_api_key_production_encrypted IS NULL
   AND spedy_environment = 'production';

UPDATE public.companies
   SET spedy_company_api_key_sandbox_encrypted = spedy_company_api_key_encrypted
 WHERE spedy_company_api_key_encrypted IS NOT NULL
   AND spedy_company_api_key_sandbox_encrypted IS NULL
   AND coalesce(spedy_environment, 'sandbox') <> 'production';

CREATE OR REPLACE FUNCTION public.set_company_spedy_company_api_key_env(p_company_id uuid, p_api_key text, p_environment text)
RETURNS void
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

  v_enc := CASE WHEN p_api_key IS NULL OR p_api_key = '' THEN NULL
                ELSE public.encrypt_sensitive_text(p_api_key, p_company_id) END;

  IF p_environment = 'production' THEN
    UPDATE public.companies
       SET spedy_company_api_key_production_encrypted = v_enc,
           spedy_company_api_key_encrypted = CASE WHEN spedy_environment = 'production' THEN v_enc ELSE spedy_company_api_key_encrypted END,
           updated_at = now()
     WHERE id = p_company_id;
  ELSE
    UPDATE public.companies
       SET spedy_company_api_key_sandbox_encrypted = v_enc,
           spedy_company_api_key_encrypted = CASE WHEN coalesce(spedy_environment,'sandbox') <> 'production' THEN v_enc ELSE spedy_company_api_key_encrypted END,
           updated_at = now()
     WHERE id = p_company_id;
  END IF;
END;
$function$;

CREATE OR REPLACE FUNCTION public.get_company_spedy_company_api_key_env(p_company_id uuid, p_environment text)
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
    SELECT coalesce(spedy_company_api_key_production_encrypted,
                    CASE WHEN spedy_environment = 'production' THEN spedy_company_api_key_encrypted END)
      INTO v_enc FROM public.companies WHERE id = p_company_id;
  ELSE
    SELECT coalesce(spedy_company_api_key_sandbox_encrypted,
                    CASE WHEN coalesce(spedy_environment,'sandbox') <> 'production' THEN spedy_company_api_key_encrypted END)
      INTO v_enc FROM public.companies WHERE id = p_company_id;
  END IF;

  IF v_enc IS NULL THEN RETURN NULL; END IF;
  RETURN public.decrypt_sensitive_text(v_enc, p_company_id);
END;
$function$;

-- Legacy RPCs passam a operar no ambiente ativo da empresa
CREATE OR REPLACE FUNCTION public.set_company_spedy_company_api_key(p_company_id uuid, p_api_key text)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $function$
DECLARE
  v_env text;
BEGIN
  SELECT CASE WHEN spedy_environment = 'production' THEN 'production' ELSE 'sandbox' END
    INTO v_env FROM public.companies WHERE id = p_company_id;
  PERFORM public.set_company_spedy_company_api_key_env(p_company_id, p_api_key, coalesce(v_env, 'sandbox'));
END;
$function$;

CREATE OR REPLACE FUNCTION public.get_company_spedy_company_api_key(p_company_id uuid)
RETURNS text
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $function$
DECLARE
  v_env text;
BEGIN
  SELECT CASE WHEN spedy_environment = 'production' THEN 'production' ELSE 'sandbox' END
    INTO v_env FROM public.companies WHERE id = p_company_id;
  RETURN public.get_company_spedy_company_api_key_env(p_company_id, coalesce(v_env, 'sandbox'));
END;
$function$;

GRANT EXECUTE ON FUNCTION public.set_company_spedy_company_api_key_env(uuid, text, text) TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.get_company_spedy_company_api_key_env(uuid, text) TO authenticated, service_role;