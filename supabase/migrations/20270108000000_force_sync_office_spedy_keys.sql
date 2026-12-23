-- 20270108000000_force_sync_office_spedy_keys.sql
-- Corrige o erro "Chave da conta (escritório)..." ao clicar em Sincronizar.
--
-- Causa: a chave da conta configurada no cofre do escritório (office_spedy_credentials)
-- era copiada para fiscal_settings apenas quando a coluna estava VAZIA (COALESCE).
-- Se fiscal_settings já tinha uma chave antiga (de outro ambiente/rotação), ela nunca
-- era substituída. A Validação lia a chave nova do cofre e funcionava; a Sincronização
-- lia a chave antiga de fiscal_settings e a Spedy recusava, exibindo o aviso da chave
-- da conta.
--
-- Correção: a sincronização passa a SOBRESCREVER fiscal_settings com a chave atual do
-- cofre do escritório (Produção e Homologação), mantendo a coluna legada alinhada.

CREATE OR REPLACE FUNCTION public.sync_office_spedy_key_to_fiscal_settings(p_tenant_id uuid DEFAULT NULL::uuid)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $function$
DECLARE
  v_tenant uuid := coalesce(p_tenant_id, public.get_user_tenant_id(auth.uid()));
  v_prod text;
  v_sand text;
  v_legacy text;
BEGIN
  IF v_tenant IS NULL THEN
    RAISE EXCEPTION 'Access denied';
  END IF;
  IF auth.uid() IS NOT NULL
     AND NOT (public.is_super_admin(auth.uid()) OR public.get_user_tenant_id(auth.uid()) = v_tenant) THEN
    RAISE EXCEPTION 'Access denied';
  END IF;

  BEGIN
    SELECT public.decrypt_sensitive_text(api_key_encrypted, tenant_id) INTO v_prod
      FROM public.office_spedy_credentials
     WHERE tenant_id = v_tenant AND environment = 'production';
  EXCEPTION WHEN OTHERS THEN
    v_prod := NULL;
  END;

  BEGIN
    SELECT public.decrypt_sensitive_text(api_key_encrypted, tenant_id) INTO v_sand
      FROM public.office_spedy_credentials
     WHERE tenant_id = v_tenant AND environment = 'sandbox';
  EXCEPTION WHEN OTHERS THEN
    v_sand := NULL;
  END;

  v_prod := NULLIF(btrim(coalesce(v_prod, '')), '');
  v_sand := NULLIF(btrim(coalesce(v_sand, '')), '');
  v_legacy := coalesce(v_prod, v_sand);

  IF v_prod IS NULL AND v_sand IS NULL THEN
    RETURN;
  END IF;

  -- Libera o gatilho que bloqueia gravação de chave em texto puro pelo navegador.
  PERFORM set_config('app.allow_spedy_key_sync', 'on', true);

  UPDATE public.fiscal_settings
     SET spedy_api_key_production = coalesce(v_prod, spedy_api_key_production),
         spedy_api_key_sandbox    = coalesce(v_sand, spedy_api_key_sandbox),
         spedy_api_key            = coalesce(v_legacy, spedy_api_key)
   WHERE tenant_id = v_tenant;

  IF NOT FOUND THEN
    BEGIN
      INSERT INTO public.fiscal_settings (tenant_id, spedy_api_key_production, spedy_api_key_sandbox, spedy_api_key)
      VALUES (v_tenant, v_prod, v_sand, v_legacy);
    EXCEPTION WHEN OTHERS THEN
      NULL;
    END;
  END IF;
END;
$function$;

GRANT EXECUTE ON FUNCTION public.sync_office_spedy_key_to_fiscal_settings(uuid) TO authenticated;
GRANT EXECUTE ON FUNCTION public.sync_office_spedy_key_to_fiscal_settings(uuid) TO service_role;

-- Aplica imediatamente para todos os escritórios que já têm chave no cofre,
-- sem precisar que o usuário salve a chave novamente.
DO $$
DECLARE
  r record;
BEGIN
  FOR r IN SELECT DISTINCT tenant_id FROM public.office_spedy_credentials LOOP
    BEGIN
      PERFORM public.sync_office_spedy_key_to_fiscal_settings(r.tenant_id);
    EXCEPTION WHEN OTHERS THEN
      RAISE NOTICE 'Falha ao sincronizar chave Spedy do tenant %: %', r.tenant_id, SQLERRM;
    END;
  END LOOP;
END $$;
