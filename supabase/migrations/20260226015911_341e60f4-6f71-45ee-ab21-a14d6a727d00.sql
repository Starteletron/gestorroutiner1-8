CREATE OR REPLACE FUNCTION public.update_client_pdv_settings(
  p_company_id UUID,
  p_cliente_obrigatorio BOOLEAN,
  p_parcelas_boleto JSONB
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_uid UUID := auth.uid();
  v_allowed BOOLEAN := false;
  v_current_config JSONB;
  v_new_config JSONB;
  v_parcelas JSONB := COALESCE(p_parcelas_boleto, '[]'::jsonb);
BEGIN
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'Not authenticated';
  END IF;

  IF jsonb_typeof(v_parcelas) <> 'array' THEN
    RAISE EXCEPTION 'pdv_parcelas_boleto must be an array';
  END IF;

  IF public.is_internal_user(v_uid) THEN
    v_allowed := public.can_access_company(v_uid, p_company_id)
      AND (
        public.is_super_admin(v_uid)
        OR public.is_admin(v_uid)
        OR public.is_responsible_for_company(v_uid, p_company_id)
      );
  ELSE
    SELECT EXISTS (
      SELECT 1
      FROM public.company_members cm
      WHERE cm.company_id = p_company_id
        AND cm.user_id = v_uid
        AND cm.status = 'ativo'
        AND (
          (cm.modulos_cliente IS NULL AND cm.modulos_escrita IS NULL)
          OR (
            cm.modulos_escrita IS NOT NULL
            AND (
              'pdv' = ANY(cm.modulos_escrita)
              OR 'pdv_configuracoes' = ANY(cm.modulos_escrita)
            )
          )
        )
    ) INTO v_allowed;
  END IF;

  IF NOT v_allowed THEN
    RAISE EXCEPTION 'Access denied';
  END IF;

  SELECT COALESCE(c.configuracoes::jsonb, '{}'::jsonb)
    INTO v_current_config
  FROM public.companies c
  WHERE c.id = p_company_id;

  IF v_current_config IS NULL THEN
    RAISE EXCEPTION 'Company not found';
  END IF;

  v_new_config := jsonb_set(
    jsonb_set(
      v_current_config,
      '{pdv_cliente_obrigatorio}',
      to_jsonb(COALESCE(p_cliente_obrigatorio, false)),
      true
    ),
    '{pdv_parcelas_boleto}',
    v_parcelas,
    true
  );

  UPDATE public.companies
  SET
    configuracoes = v_new_config,
    updated_at = now()
  WHERE id = p_company_id;

  RETURN v_new_config;
END;
$$;

REVOKE ALL ON FUNCTION public.update_client_pdv_settings(UUID, BOOLEAN, JSONB) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.update_client_pdv_settings(UUID, BOOLEAN, JSONB) TO authenticated;