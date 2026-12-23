-- Garante a estrutura e as permissões da configuração da chave da conta Spedy do escritório.
-- A tabela guarda a chave criptografada por ambiente (sandbox/production) e nunca é lida diretamente pelo cliente.

CREATE TABLE IF NOT EXISTS public.office_spedy_credentials (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  tenant_id UUID NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE,
  environment TEXT NOT NULL CHECK (environment IN ('sandbox','production')),
  api_key_encrypted BYTEA NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_by UUID,
  UNIQUE (tenant_id, environment)
);

ALTER TABLE public.office_spedy_credentials ENABLE ROW LEVEL SECURITY;

-- Nenhum acesso direto pelo cliente (o acesso é feito apenas pelas funções SECURITY DEFINER).
DROP POLICY IF EXISTS "No direct client access to office spedy credentials" ON public.office_spedy_credentials;
CREATE POLICY "No direct client access to office spedy credentials"
  ON public.office_spedy_credentials FOR SELECT
  TO authenticated
  USING (false);

REVOKE ALL ON public.office_spedy_credentials FROM anon, authenticated;
GRANT ALL ON public.office_spedy_credentials TO service_role;

-- Permissões de execução das funções de leitura/gravação do status e da chave.
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_proc p JOIN pg_namespace n ON n.oid = p.pronamespace
             WHERE n.nspname = 'public' AND p.proname = 'get_office_spedy_credentials_status') THEN
    GRANT EXECUTE ON FUNCTION public.get_office_spedy_credentials_status(uuid) TO authenticated;
  END IF;
  IF EXISTS (SELECT 1 FROM pg_proc p JOIN pg_namespace n ON n.oid = p.pronamespace
             WHERE n.nspname = 'public' AND p.proname = 'set_office_spedy_api_key') THEN
    GRANT EXECUTE ON FUNCTION public.set_office_spedy_api_key(text, text, uuid) TO authenticated;
  END IF;
END $$;
