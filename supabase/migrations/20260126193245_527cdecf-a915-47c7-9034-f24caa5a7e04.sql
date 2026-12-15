-- Função para gerar hash da chave usando md5 nativo
CREATE OR REPLACE FUNCTION public.hash_api_key(api_key TEXT)
RETURNS TEXT
LANGUAGE sql
IMMUTABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT md5(api_key || 'aliar_api_salt_2026');
$$;

-- Função para validar uma chave de API (para uso em edge functions)
CREATE OR REPLACE FUNCTION public.validate_api_key(api_key TEXT)
RETURNS TABLE (
  tenant_id UUID,
  permissions JSONB,
  is_valid BOOLEAN
)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  key_prefix VARCHAR(20);
  key_hash VARCHAR(255);
  v_tenant_id UUID;
  v_permissions JSONB;
  v_api_key_id UUID;
BEGIN
  -- Extrair prefixo (primeiros 8 caracteres)
  key_prefix := LEFT(api_key, 8);
  key_hash := public.hash_api_key(api_key);
  
  -- Buscar chave válida
  SELECT ak.id, ak.tenant_id, ak.permissions
  INTO v_api_key_id, v_tenant_id, v_permissions
  FROM public.api_keys ak
  WHERE ak.key_prefix = key_prefix
    AND ak.key_hash = key_hash
    AND ak.is_active = true
    AND (ak.expires_at IS NULL OR ak.expires_at > now());
  
  IF v_api_key_id IS NOT NULL THEN
    -- Atualizar last_used_at
    UPDATE public.api_keys SET last_used_at = now() WHERE id = v_api_key_id;
    
    RETURN QUERY SELECT v_tenant_id, v_permissions, true;
  ELSE
    RETURN QUERY SELECT NULL::UUID, NULL::JSONB, false;
  END IF;
END;
$$;