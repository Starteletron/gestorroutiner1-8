-- Corrige o erro ao clicar em "Sincronizar" na integração Spedy.
-- Causa: get_company_spedy_api_key() (usada pela sincronização e pelo envio do certificado)
-- lia apenas a coluna legada companies.spedy_api_key_encrypted, que está vazia nas empresas
-- que guardam a chave por ambiente (spedy_api_key_production_encrypted / _sandbox_encrypted)
-- ou que usam a chave da conta do escritório (office_spedy_credentials).
-- A validação funcionava porque usa get_company_spedy_api_key_env(), que lê a coluna do ambiente.
--
-- Nova ordem de resolução da chave da conta:
--   1) chave da empresa no ambiente ativo (coluna por ambiente)
--   2) chave legada da empresa (spedy_api_key_encrypted)
--   3) chave da conta do escritório (office_spedy_credentials) no mesmo ambiente

CREATE OR REPLACE FUNCTION public.get_company_spedy_api_key(p_company_id uuid)
RETURNS text
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $function$
DECLARE
  v_legacy bytea;
  v_prod bytea;
  v_sand bytea;
  v_env text;
  v_tenant uuid;
  v_office bytea;
  v_enc bytea;
  v_active text;
BEGIN
  -- auth.uid() IS NULL => chamada interna via service_role (edge functions)
  IF auth.uid() IS NOT NULL AND NOT public.can_manage_company_fiscal(auth.uid(), p_company_id) THEN
    RAISE EXCEPTION 'Access denied';
  END IF;

  SELECT spedy_api_key_encrypted,
         spedy_api_key_production_encrypted,
         spedy_api_key_sandbox_encrypted,
         spedy_environment,
         tenant_id
    INTO v_legacy, v_prod, v_sand, v_env, v_tenant
    FROM public.companies
   WHERE id = p_company_id;

  v_active := CASE WHEN v_env = 'production' THEN 'production' ELSE 'sandbox' END;

  -- 1) chave da empresa no ambiente ativo
  v_enc := CASE WHEN v_active = 'production' THEN v_prod ELSE v_sand END;

  -- 2) chave legada da empresa
  IF v_enc IS NULL THEN
    v_enc := v_legacy;
  END IF;

  -- 3) chave da conta do escritório no mesmo ambiente
  IF v_enc IS NULL AND v_tenant IS NOT NULL THEN
    SELECT api_key_encrypted INTO v_office
      FROM public.office_spedy_credentials
     WHERE tenant_id = v_tenant AND environment = v_active;
    v_enc := v_office;
  END IF;

  IF v_enc IS NULL THEN
    RETURN NULL;
  END IF;

  RETURN public.decrypt_sensitive_text(v_enc);
END;
$function$;

CREATE OR REPLACE FUNCTION public.get_company_spedy_api_key_env(p_company_id uuid, p_environment text)
RETURNS text
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $function$
DECLARE
  v_legacy bytea;
  v_prod bytea;
  v_sand bytea;
  v_tenant uuid;
  v_office bytea;
  v_enc bytea;
  v_env text;
BEGIN
  IF auth.uid() IS NOT NULL AND NOT public.can_manage_company_fiscal(auth.uid(), p_company_id) THEN
    RAISE EXCEPTION 'Access denied';
  END IF;

  v_env := CASE WHEN p_environment = 'production' THEN 'production' ELSE 'sandbox' END;

  SELECT spedy_api_key_encrypted,
         spedy_api_key_production_encrypted,
         spedy_api_key_sandbox_encrypted,
         tenant_id
    INTO v_legacy, v_prod, v_sand, v_tenant
    FROM public.companies
   WHERE id = p_company_id;

  -- 1) chave da empresa no ambiente informado
  v_enc := CASE WHEN v_env = 'production' THEN v_prod ELSE v_sand END;

  -- 2) chave legada da empresa
  IF v_enc IS NULL THEN
    v_enc := v_legacy;
  END IF;

  -- 3) chave da conta do escritório no mesmo ambiente
  IF v_enc IS NULL AND v_tenant IS NOT NULL THEN
    SELECT api_key_encrypted INTO v_office
      FROM public.office_spedy_credentials
     WHERE tenant_id = v_tenant AND environment = v_env;
    v_enc := v_office;
  END IF;

  IF v_enc IS NULL THEN
    RETURN NULL;
  END IF;

  RETURN public.decrypt_sensitive_text(v_enc);
END;
$function$;

GRANT EXECUTE ON FUNCTION public.get_company_spedy_api_key(uuid) TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.get_company_spedy_api_key_env(uuid, text) TO authenticated, service_role;
