-- Corrige bug de ambiguidade de nomes de variáveis na função validate_api_key
DROP FUNCTION IF EXISTS public.validate_api_key(TEXT);

CREATE FUNCTION public.validate_api_key(api_key TEXT)
RETURNS TABLE (
  tenant_id UUID,
  permissions JSONB,
  is_valid BOOLEAN,
  api_key_id UUID
)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_key_prefix VARCHAR(20);
  v_key_hash VARCHAR(255);
  v_tenant_id UUID;
  v_permissions JSONB;
  v_api_key_id UUID;
BEGIN
  v_key_prefix := LEFT(api_key, 8);
  v_key_hash := public.hash_api_key(api_key);
  
  SELECT ak.id, ak.tenant_id, ak.permissions
  INTO v_api_key_id, v_tenant_id, v_permissions
  FROM public.api_keys ak
  WHERE ak.key_prefix = v_key_prefix
    AND ak.key_hash = v_key_hash
    AND ak.is_active = true
    AND (ak.expires_at IS NULL OR ak.expires_at > now());
  
  IF v_api_key_id IS NOT NULL THEN
    UPDATE public.api_keys SET last_used_at = now() WHERE id = v_api_key_id;
    RETURN QUERY SELECT v_tenant_id, v_permissions, true, v_api_key_id;
  ELSE
    RETURN QUERY SELECT NULL::UUID, NULL::JSONB, false, NULL::UUID;
  END IF;
END;
$$;