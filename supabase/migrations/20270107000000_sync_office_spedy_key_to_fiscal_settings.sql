-- ============================================================================
-- Sincroniza a "Chave da conta (escritório)" salva em office_spedy_credentials
-- com fiscal_settings (spedy_api_key_production / spedy_api_key_sandbox /
-- spedy_api_key), que é de onde a função spedy-company-config lê a chave da
-- conta. Sem isso, a tela mostra "Produção: configurada" mas a validação
-- continua respondendo "Chave da conta (escritório) ... cole em Chave da conta".
-- ============================================================================

-- 1) Trigger de proteção: continua bloqueando gravação de chave em texto puro
--    feita pelo navegador (usuário autenticado), mas permite a sincronização
--    feita pelo servidor / funções internas (auth.uid() nulo ou flag interna).
CREATE OR REPLACE FUNCTION public.fiscal_settings_block_plain_spedy_keys()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_allow boolean := coalesce(current_setting('app.allow_spedy_key_sync', true), '') = 'on';
BEGIN
  IF auth.uid() IS NOT NULL AND NOT v_allow THEN
    IF TG_OP = 'INSERT' THEN
      IF NEW.spedy_api_key IS NOT NULL
         OR NEW.spedy_api_key_production IS NOT NULL
         OR NEW.spedy_api_key_sandbox IS NOT NULL THEN
        RAISE EXCEPTION 'Não é permitido salvar chaves Spedy em texto puro por aqui. Use Configurações › Integração Spedy.';
      END IF;
    ELSE
      IF (NEW.spedy_api_key IS DISTINCT FROM OLD.spedy_api_key AND NEW.spedy_api_key IS NOT NULL)
         OR (NEW.spedy_api_key_production IS DISTINCT FROM OLD.spedy_api_key_production AND NEW.spedy_api_key_production IS NOT NULL)
         OR (NEW.spedy_api_key_sandbox IS DISTINCT FROM OLD.spedy_api_key_sandbox AND NEW.spedy_api_key_sandbox IS NOT NULL) THEN
        RAISE EXCEPTION 'Não é permitido salvar chaves Spedy em texto puro por aqui. Use Configurações › Integração Spedy.';
      END IF;
    END IF;
  END IF;
  RETURN NEW;
END;
$$;

-- 2) Copia as chaves do escritório já configuradas para fiscal_settings.
UPDATE public.fiscal_settings fs
   SET spedy_api_key_production = COALESCE(NULLIF(fs.spedy_api_key_production, ''), public.decrypt_sensitive_text(c.api_key_encrypted, c.tenant_id))
  FROM public.office_spedy_credentials c
 WHERE c.tenant_id = fs.tenant_id
   AND c.environment = 'production';

UPDATE public.fiscal_settings fs
   SET spedy_api_key_sandbox = COALESCE(NULLIF(fs.spedy_api_key_sandbox, ''), public.decrypt_sensitive_text(c.api_key_encrypted, c.tenant_id))
  FROM public.office_spedy_credentials c
 WHERE c.tenant_id = fs.tenant_id
   AND c.environment = 'sandbox';

UPDATE public.fiscal_settings fs
   SET spedy_api_key = COALESCE(NULLIF(fs.spedy_api_key, ''), NULLIF(fs.spedy_api_key_production, ''), NULLIF(fs.spedy_api_key_sandbox, ''))
 WHERE fs.spedy_api_key IS NULL OR fs.spedy_api_key = '';

-- 3) Ao salvar/remover a chave do escritório, mantém fiscal_settings em sincronia.
CREATE OR REPLACE FUNCTION public.set_office_spedy_api_key(p_environment text, p_api_key text, p_tenant_id uuid DEFAULT NULL::uuid)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_tenant uuid := coalesce(p_tenant_id, public.get_user_tenant_id(auth.uid()));
  v_key text := btrim(coalesce(p_api_key, ''));
BEGIN
  IF p_environment NOT IN ('sandbox','production') THEN RAISE EXCEPTION 'Ambiente inválido'; END IF;
  IF v_tenant IS NULL OR NOT public.can_manage_office_spedy(auth.uid(), v_tenant) THEN RAISE EXCEPTION 'Access denied'; END IF;

  PERFORM set_config('app.allow_spedy_key_sync', 'on', true);

  IF v_key = '' THEN
    DELETE FROM public.office_spedy_credentials WHERE tenant_id = v_tenant AND environment = p_environment;
    UPDATE public.fiscal_settings
       SET spedy_api_key_production = CASE WHEN p_environment = 'production' THEN NULL ELSE spedy_api_key_production END,
           spedy_api_key_sandbox = CASE WHEN p_environment = 'sandbox' THEN NULL ELSE spedy_api_key_sandbox END,
           spedy_api_key = CASE WHEN p_environment = 'production' THEN spedy_api_key_sandbox ELSE spedy_api_key_production END
     WHERE tenant_id = v_tenant;
    RETURN;
  END IF;

  IF position('*' in v_key) > 0 THEN RAISE EXCEPTION 'A chave está mascarada. Cole a chave completa.'; END IF;

  INSERT INTO public.office_spedy_credentials (tenant_id, environment, api_key_encrypted, updated_by)
  VALUES (v_tenant, p_environment, public.encrypt_sensitive_text(v_key, v_tenant), auth.uid())
  ON CONFLICT (tenant_id, environment) DO UPDATE
    SET api_key_encrypted = EXCLUDED.api_key_encrypted, updated_by = auth.uid(), updated_at = now();

  UPDATE public.fiscal_settings
     SET spedy_api_key_production = CASE WHEN p_environment = 'production' THEN v_key ELSE spedy_api_key_production END,
         spedy_api_key_sandbox = CASE WHEN p_environment = 'sandbox' THEN v_key ELSE spedy_api_key_sandbox END,
         spedy_api_key = CASE WHEN p_environment = 'production' THEN v_key ELSE COALESCE(NULLIF(spedy_api_key, ''), v_key) END
   WHERE tenant_id = v_tenant;
END;
$$;

-- 4) Leitura da chave do escritório: libera também para usuários do próprio
--    escritório (caso a função spedy-company-config use o JWT do usuário).
CREATE OR REPLACE FUNCTION public.get_office_spedy_api_key(p_tenant_id uuid, p_environment text)
RETURNS text
LANGUAGE plpgsql
STABLE SECURITY DEFINER
SET search_path = public
AS $$
DECLARE v_enc bytea;
BEGIN
  IF auth.uid() IS NOT NULL
     AND NOT (public.is_super_admin(auth.uid()) OR public.get_user_tenant_id(auth.uid()) = p_tenant_id) THEN
    RAISE EXCEPTION 'Access denied';
  END IF;
  SELECT api_key_encrypted INTO v_enc FROM public.office_spedy_credentials
   WHERE tenant_id = p_tenant_id AND environment = p_environment;
  IF v_enc IS NULL THEN RETURN NULL; END IF;
  RETURN public.decrypt_sensitive_text(v_enc, p_tenant_id);
END;
$$;

-- 5) RPC de sincronização sob demanda (chamada pela tela antes de validar/sincronizar).
CREATE OR REPLACE FUNCTION public.sync_office_spedy_key_to_fiscal_settings(p_tenant_id uuid DEFAULT NULL::uuid)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_tenant uuid := coalesce(p_tenant_id, public.get_user_tenant_id(auth.uid()));
  v_prod text;
  v_sand text;
BEGIN
  IF v_tenant IS NULL OR NOT (public.is_super_admin(auth.uid()) OR public.get_user_tenant_id(auth.uid()) = v_tenant) THEN
    RAISE EXCEPTION 'Access denied';
  END IF;

  SELECT public.decrypt_sensitive_text(api_key_encrypted, tenant_id) INTO v_prod
    FROM public.office_spedy_credentials WHERE tenant_id = v_tenant AND environment = 'production';
  SELECT public.decrypt_sensitive_text(api_key_encrypted, tenant_id) INTO v_sand
    FROM public.office_spedy_credentials WHERE tenant_id = v_tenant AND environment = 'sandbox';

  IF v_prod IS NULL AND v_sand IS NULL THEN RETURN; END IF;

  PERFORM set_config('app.allow_spedy_key_sync', 'on', true);

  UPDATE public.fiscal_settings
     SET spedy_api_key_production = COALESCE(NULLIF(spedy_api_key_production, ''), v_prod),
         spedy_api_key_sandbox = COALESCE(NULLIF(spedy_api_key_sandbox, ''), v_sand),
         spedy_api_key = COALESCE(NULLIF(spedy_api_key, ''), v_prod, v_sand)
   WHERE tenant_id = v_tenant;
END;
$$;

GRANT EXECUTE ON FUNCTION public.get_office_spedy_api_key(uuid, text) TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.set_office_spedy_api_key(text, text, uuid) TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.sync_office_spedy_key_to_fiscal_settings(uuid) TO authenticated, service_role;
