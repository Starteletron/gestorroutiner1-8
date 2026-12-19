-- ============================================================================
-- Responsáveis Técnicos (Contadores) — cadastro central por escritório (tenant)
-- e vínculo N:N com as empresas (company_responsaveis_tecnicos).
-- Migration idempotente: pode ser executada novamente sem perder dados.
-- ============================================================================

-- ----------------------------------------------------------------------------
-- 1. Tabela de responsáveis técnicos
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.responsaveis_tecnicos (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id UUID NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE,
  nome TEXT NOT NULL,
  cpf TEXT NOT NULL,
  data_nascimento DATE,
  crc_numero TEXT NOT NULL,
  crc_uf TEXT NOT NULL,
  crc_categoria TEXT,
  crc_situacao TEXT NOT NULL DEFAULT 'ativo',
  cep TEXT,
  logradouro TEXT,
  numero TEXT,
  complemento TEXT,
  bairro TEXT,
  municipio TEXT,
  uf TEXT,
  email TEXT,
  telefone TEXT,
  celular TEXT,
  cargo TEXT,
  observacoes TEXT,
  ativo BOOLEAN NOT NULL DEFAULT true,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- Garante colunas caso a tabela já exista de uma execução parcial anterior
ALTER TABLE public.responsaveis_tecnicos ADD COLUMN IF NOT EXISTS tenant_id UUID;
ALTER TABLE public.responsaveis_tecnicos ADD COLUMN IF NOT EXISTS nome TEXT;
ALTER TABLE public.responsaveis_tecnicos ADD COLUMN IF NOT EXISTS cpf TEXT;
ALTER TABLE public.responsaveis_tecnicos ADD COLUMN IF NOT EXISTS data_nascimento DATE;
ALTER TABLE public.responsaveis_tecnicos ADD COLUMN IF NOT EXISTS crc_numero TEXT;
ALTER TABLE public.responsaveis_tecnicos ADD COLUMN IF NOT EXISTS crc_uf TEXT;
ALTER TABLE public.responsaveis_tecnicos ADD COLUMN IF NOT EXISTS crc_categoria TEXT;
ALTER TABLE public.responsaveis_tecnicos ADD COLUMN IF NOT EXISTS crc_situacao TEXT DEFAULT 'ativo';
ALTER TABLE public.responsaveis_tecnicos ADD COLUMN IF NOT EXISTS cep TEXT;
ALTER TABLE public.responsaveis_tecnicos ADD COLUMN IF NOT EXISTS logradouro TEXT;
ALTER TABLE public.responsaveis_tecnicos ADD COLUMN IF NOT EXISTS numero TEXT;
ALTER TABLE public.responsaveis_tecnicos ADD COLUMN IF NOT EXISTS complemento TEXT;
ALTER TABLE public.responsaveis_tecnicos ADD COLUMN IF NOT EXISTS bairro TEXT;
ALTER TABLE public.responsaveis_tecnicos ADD COLUMN IF NOT EXISTS municipio TEXT;
ALTER TABLE public.responsaveis_tecnicos ADD COLUMN IF NOT EXISTS uf TEXT;
ALTER TABLE public.responsaveis_tecnicos ADD COLUMN IF NOT EXISTS email TEXT;
ALTER TABLE public.responsaveis_tecnicos ADD COLUMN IF NOT EXISTS telefone TEXT;
ALTER TABLE public.responsaveis_tecnicos ADD COLUMN IF NOT EXISTS celular TEXT;
ALTER TABLE public.responsaveis_tecnicos ADD COLUMN IF NOT EXISTS cargo TEXT;
ALTER TABLE public.responsaveis_tecnicos ADD COLUMN IF NOT EXISTS observacoes TEXT;
ALTER TABLE public.responsaveis_tecnicos ADD COLUMN IF NOT EXISTS ativo BOOLEAN DEFAULT true;
ALTER TABLE public.responsaveis_tecnicos ADD COLUMN IF NOT EXISTS created_at TIMESTAMPTZ DEFAULT now();
ALTER TABLE public.responsaveis_tecnicos ADD COLUMN IF NOT EXISTS updated_at TIMESTAMPTZ DEFAULT now();

-- Índices de apoio
CREATE INDEX IF NOT EXISTS idx_responsaveis_tecnicos_tenant ON public.responsaveis_tecnicos(tenant_id);
CREATE INDEX IF NOT EXISTS idx_responsaveis_tecnicos_nome ON public.responsaveis_tecnicos(nome);

-- Evita cadastros duplicados de contadores dentro do mesmo escritório
CREATE UNIQUE INDEX IF NOT EXISTS uq_responsaveis_tecnicos_tenant_cpf
  ON public.responsaveis_tecnicos(tenant_id, cpf);
CREATE UNIQUE INDEX IF NOT EXISTS uq_responsaveis_tecnicos_tenant_crc
  ON public.responsaveis_tecnicos(tenant_id, crc_numero, crc_uf);

-- Trigger de updated_at
DROP TRIGGER IF EXISTS update_responsaveis_tecnicos_updated_at ON public.responsaveis_tecnicos;
CREATE TRIGGER update_responsaveis_tecnicos_updated_at
  BEFORE UPDATE ON public.responsaveis_tecnicos
  FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

-- ----------------------------------------------------------------------------
-- 2. Tabela de vínculo empresa <-> responsável técnico
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.company_responsaveis_tecnicos (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id UUID NOT NULL REFERENCES public.companies(id) ON DELETE CASCADE,
  responsavel_id UUID NOT NULL REFERENCES public.responsaveis_tecnicos(id) ON DELETE CASCADE,
  principal BOOLEAN NOT NULL DEFAULT false,
  funcao TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

ALTER TABLE public.company_responsaveis_tecnicos ADD COLUMN IF NOT EXISTS company_id UUID;
ALTER TABLE public.company_responsaveis_tecnicos ADD COLUMN IF NOT EXISTS responsavel_id UUID;
ALTER TABLE public.company_responsaveis_tecnicos ADD COLUMN IF NOT EXISTS principal BOOLEAN DEFAULT false;
ALTER TABLE public.company_responsaveis_tecnicos ADD COLUMN IF NOT EXISTS funcao TEXT;
ALTER TABLE public.company_responsaveis_tecnicos ADD COLUMN IF NOT EXISTS created_at TIMESTAMPTZ DEFAULT now();
ALTER TABLE public.company_responsaveis_tecnicos ADD COLUMN IF NOT EXISTS updated_at TIMESTAMPTZ DEFAULT now();

CREATE INDEX IF NOT EXISTS idx_company_resp_tecnicos_company ON public.company_responsaveis_tecnicos(company_id);
CREATE INDEX IF NOT EXISTS idx_company_resp_tecnicos_responsavel ON public.company_responsaveis_tecnicos(responsavel_id);

-- Um contador só pode estar vinculado uma vez à mesma empresa
CREATE UNIQUE INDEX IF NOT EXISTS uq_company_resp_tecnicos_company_responsavel
  ON public.company_responsaveis_tecnicos(company_id, responsavel_id);

-- Apenas um responsável principal por empresa
CREATE UNIQUE INDEX IF NOT EXISTS uq_company_resp_tecnicos_principal
  ON public.company_responsaveis_tecnicos(company_id)
  WHERE principal = true;

DROP TRIGGER IF EXISTS update_company_responsaveis_tecnicos_updated_at ON public.company_responsaveis_tecnicos;
CREATE TRIGGER update_company_responsaveis_tecnicos_updated_at
  BEFORE UPDATE ON public.company_responsaveis_tecnicos
  FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

-- ----------------------------------------------------------------------------
-- 3. Validação: impede vincular responsável inativo e vínculo entre escritórios
-- ----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.validate_company_responsavel_tecnico()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_ativo BOOLEAN;
  v_tenant UUID;
  v_company_tenant UUID;
BEGIN
  SELECT ativo, tenant_id INTO v_ativo, v_tenant
  FROM public.responsaveis_tecnicos
  WHERE id = NEW.responsavel_id;

  IF v_ativo IS NULL THEN
    RAISE EXCEPTION 'Responsável técnico não encontrado.';
  END IF;

  IF NOT v_ativo THEN
    RAISE EXCEPTION 'Responsáveis técnicos inativos não podem ser vinculados a empresas.';
  END IF;

  SELECT tenant_id INTO v_company_tenant
  FROM public.companies
  WHERE id = NEW.company_id;

  IF v_company_tenant IS NOT NULL AND v_tenant IS NOT NULL AND v_company_tenant <> v_tenant THEN
    RAISE EXCEPTION 'O responsável técnico pertence a outro escritório.';
  END IF;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_validate_company_responsavel_tecnico ON public.company_responsaveis_tecnicos;
CREATE TRIGGER trg_validate_company_responsavel_tecnico
  BEFORE INSERT OR UPDATE OF responsavel_id, company_id ON public.company_responsaveis_tecnicos
  FOR EACH ROW EXECUTE FUNCTION public.validate_company_responsavel_tecnico();

-- ----------------------------------------------------------------------------
-- 4. RLS — isolamento por escritório (tenant)
-- ----------------------------------------------------------------------------
ALTER TABLE public.responsaveis_tecnicos ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.company_responsaveis_tecnicos ENABLE ROW LEVEL SECURITY;

-- responsaveis_tecnicos: leitura pelo próprio escritório (ou super_admin)
DROP POLICY IF EXISTS "Responsaveis tecnicos: leitura do proprio escritorio" ON public.responsaveis_tecnicos;
CREATE POLICY "Responsaveis tecnicos: leitura do proprio escritorio"
  ON public.responsaveis_tecnicos
  FOR SELECT
  TO authenticated
  USING (
    public.is_super_admin(auth.uid())
    OR (
      tenant_id = public.get_user_tenant_id(auth.uid())
      AND (public.is_admin(auth.uid()) OR public.is_internal_user(auth.uid()))
    )
  );

-- responsaveis_tecnicos: gestão pelo próprio escritório (ou super_admin)
DROP POLICY IF EXISTS "Responsaveis tecnicos: gestao do proprio escritorio" ON public.responsaveis_tecnicos;
CREATE POLICY "Responsaveis tecnicos: gestao do proprio escritorio"
  ON public.responsaveis_tecnicos
  FOR ALL
  TO authenticated
  USING (
    public.is_super_admin(auth.uid())
    OR (
      tenant_id = public.get_user_tenant_id(auth.uid())
      AND (public.is_admin(auth.uid()) OR public.is_internal_user(auth.uid()))
    )
  )
  WITH CHECK (
    public.is_super_admin(auth.uid())
    OR (
      tenant_id = public.get_user_tenant_id(auth.uid())
      AND (public.is_admin(auth.uid()) OR public.is_internal_user(auth.uid()))
    )
  );

-- company_responsaveis_tecnicos: leitura para quem tem acesso à empresa ou é do mesmo escritório
DROP POLICY IF EXISTS "Vinculos resp tecnicos: leitura" ON public.company_responsaveis_tecnicos;
CREATE POLICY "Vinculos resp tecnicos: leitura"
  ON public.company_responsaveis_tecnicos
  FOR SELECT
  TO authenticated
  USING (
    public.is_super_admin(auth.uid())
    OR public.can_access_company(auth.uid(), company_id)
    OR EXISTS (
      SELECT 1 FROM public.companies c
      WHERE c.id = company_id
        AND c.tenant_id = public.get_user_tenant_id(auth.uid())
        AND (public.is_admin(auth.uid()) OR public.is_internal_user(auth.uid()))
    )
  );

-- company_responsaveis_tecnicos: gestão pelo escritório dono da empresa (ou super_admin)
DROP POLICY IF EXISTS "Vinculos resp tecnicos: gestao" ON public.company_responsaveis_tecnicos;
CREATE POLICY "Vinculos resp tecnicos: gestao"
  ON public.company_responsaveis_tecnicos
  FOR ALL
  TO authenticated
  USING (
    public.is_super_admin(auth.uid())
    OR EXISTS (
      SELECT 1 FROM public.companies c
      WHERE c.id = company_id
        AND c.tenant_id = public.get_user_tenant_id(auth.uid())
        AND (public.is_admin(auth.uid()) OR public.is_internal_user(auth.uid()))
    )
  )
  WITH CHECK (
    public.is_super_admin(auth.uid())
    OR EXISTS (
      SELECT 1 FROM public.companies c
      WHERE c.id = company_id
        AND c.tenant_id = public.get_user_tenant_id(auth.uid())
        AND (public.is_admin(auth.uid()) OR public.is_internal_user(auth.uid()))
    )
  );

-- ----------------------------------------------------------------------------
-- 5. Grants
-- ----------------------------------------------------------------------------
GRANT SELECT, INSERT, UPDATE, DELETE ON public.responsaveis_tecnicos TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.company_responsaveis_tecnicos TO authenticated;
GRANT ALL ON public.responsaveis_tecnicos TO service_role;
GRANT ALL ON public.company_responsaveis_tecnicos TO service_role;

-- ----------------------------------------------------------------------------
-- 6. Atualiza o schema cache do PostgREST/Supabase
-- ----------------------------------------------------------------------------
NOTIFY pgrst, 'reload schema';
-- reexecutar
