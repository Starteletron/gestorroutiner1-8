CREATE OR REPLACE FUNCTION public.get_company_spedy_api_key(p_company_id uuid)
 RETURNS text
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
  v_enc BYTEA;
BEGIN
  -- auth.uid() IS NULL => chamada interna via service_role (edge functions)
  IF auth.uid() IS NOT NULL AND NOT public.can_manage_company_fiscal(auth.uid(), p_company_id) THEN
    RAISE EXCEPTION 'Access denied';
  END IF;

  SELECT spedy_api_key_encrypted INTO v_enc FROM public.companies WHERE id = p_company_id;
  IF v_enc IS NULL THEN RETURN NULL; END IF;
  RETURN public.decrypt_sensitive_text(v_enc, p_company_id);
END;
$function$;

REVOKE EXECUTE ON FUNCTION public.get_company_spedy_api_key(uuid) FROM anon;
GRANT EXECUTE ON FUNCTION public.get_company_spedy_api_key(uuid) TO authenticated, service_role;