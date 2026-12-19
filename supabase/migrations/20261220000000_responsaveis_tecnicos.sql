-- ============================================================================
-- Responsáveis Técnicos (Contadores) + vínculo com empresas
-- Idempotente: pode ser executada novamente sem perder dados.
-- ============================================================================

-- ----------------------------------------------------------------------------
-- 1. Tabela: responsaveis_tecnicos (cadastro central por escritório/tenant)
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.responsaveis_tecnicos (
  id              uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id       uuid NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE,
  nome            text NOT NULL,
  cpf             text NOT NULL,
  data_nascimento date,
  crc_numero      text NOT NULL,
  crc_uf          text NOT NULL,
  crc_categoria   text,
  crc_situacao    text NOT NULL DEFAULT 'ativo',
  cep             text,
  logradouro      text,
  numero          text,
  complemento     text,
  bairro          text,
  municipio       text,
  uf              text,
  email           text,
  telefone        text,
  celular         text,
  cargo           text,
  observacoes     text,
  ativo           boolean NOT NULL DEFAULT true,
  created_at      timestamptz NOT NULL DEFAULT now(),
  updated_at      timestamptz NOT NULL DEFAULT now()
);

-- Garante colunas caso a tabela já existisse de uma execução parcial anterior
ALTER TABLE public.responsaveis_tecnicos ADD COLUMN IF NOT EXISTS tenant_id uuid;
ALTER TABLE public.responsaveis_tecnicos ADD COLUMN IF NOT EXISTS nome text;
ALTER TABLE public.responsaveis_tecnicos ADD COLUMN IF NOT EXISTS cpf text;
ALTER TABLE public.responsaveis_tecnicos ADD COLUMN IF NOT EXISTS data_nascimento date;
ALTER TABLE public.responsaveis_tecnicos ADD COLUMN IF NOT EXISTS crc_numero text;
ALTER TABLE public.responsaveis_tecnicos ADD COLUMN IF NOT EXISTS crc_uf text;
ALTER TABLE public.responsaveis_tecnicos ADD COLUMN IF NOT EXISTS crc_categoria text;
ALTER TABLE public.responsaveis_tecnicos ADD COLUMN IF NOT EXISTS crc_situacao text DEFAULT 'ativo';
ALTER TABLE public.responsaveis_tecnicos ADD COLUMN IF NOT EXISTS cep text;
ALTER TABLE public.responsaveis_tecnicos ADD COLUMN IF NOT EXISTS logradouro text;
ALTER TABLE public.responsaveis_tecnicos ADD COLUMN IF NOT EXISTS numero text;
ALTER TABLE public.responsaveis_tecnicos ADD COLUMN IF NOT EXISTS complemento text;
ALTER TABLE public.responsaveis_tecnicos ADD COLUMN IF NOT EXISTS bairro text;
ALTER TABLE public.responsaveis_tecnicos ADD COLUMN IF NOT EXISTS municipio text;
ALTER TABLE public.responsaveis_tecnicos ADD COLUMN IF NOT EXISTS uf text;
ALTER TABLE public.responsaveis_tecnicos ADD COLUMN IF NOT EXISTS email text;
ALTER TABLE public.responsaveis_tecnicos ADD COLUMN IF NOT EXISTS telefone text;
ALTER TABLE public.responsaveis_tecnicos ADD COLUMN IF NOT EXISTS celular text;
ALTER TABLE public.responsaveis_tecnicos ADD COLUMN IF NOT EXISTS cargo text;
ALTER TABLE public.responsaveis_tecnicos ADD COLUMN IF NOT EXISTS observacoes text;
ALTER TABLE public.responsaveis_tecnicos ADD COLUMN IF NOT EXISTS ativo boolean DEFAULT true;
ALTER TABLE public.responsaveis_tecnicos ADD COLUMN IF NOT EXISTS created_at timestamptz DEFAULT now();
ALTER TABLE public.responsaveis_tecnicos ADD COLUMN IF NOT EXISTS updated_at timestamptz DEFAULT now();

-- ----------------------------------------------------------------------------
-- 2. Tabela: company_responsaveis_tecnicos (vínculo N:N empresa ↔ contador)
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.company_responsaveis_tecnicos (
  id             uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id     uuid NOT NULL REFERENCES public.companies(id) ON DELETE CASCADE,
  responsavel_id uuid NOT NULL REFERENCES public.responsaveis_tecnicos(id) ON DELETE CASCADE,
  principal      boolean NOT NULL DEFAULT false,
  funcao         text,
  created_at     timestamptz NOT NULL DEFAULT now(),
  updated_at     timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE public.company_responsaveis_tecnicos ADD COLUMN IF NOT EXISTS company_id uuid;
ALTER TABLE public.company_responsaveis_tecnicos ADD COLUMN IF NOT EXISTS responsavel_id uuid;
ALTER TABLE public.company_responsaveis_tecnicos ADD COLUMN IF NOT EXISTS principal boolean DEFAULT false;
ALTER TABLE public.company_responsaveis_tecnicos ADD COLUMN IF NOT EXISTS funcao text;
ALTER TABLE public.company_responsaveis_tecnicos ADD COLUMN IF NOT EXISTS created_at timestamptz DEFAULT now();
ALTER TABLE public.company_responsaveis_tecnicos ADD COLUMN IF NOT EXISTS updated_at timestamptz DEFAULT now();

-- ----------------------------------------------------------------------------
-- 3. Índices e restrições
-- ----------------------------------------------------------------------------
-- Evita CPF duplicado dentro do mesmo escritório
CREATE UNIQUE INDEX IF NOT EXISTS uq_responsaveis_tecnicos_tenant_cpf
  ON public.responsaveis_tecnicos (tenant_id, cpf);

-- Evita CRC/UF duplicado dentro do mesmo escritório
CREATE UNIQUE INDEX IF NOT EXISTS uq_responsaveis_tecnicos_tenant_crc
  ON public.responsaveis_tecnicos (tenant_id, crc_numero, crc_uf);

CREATE INDEX IF NOT EXISTS idx_responsaveis_tecnicos_tenant
  ON public.responsaveis_tecnicos (tenant_id);

CREATE INDEX IF NOT EXISTS idx_responsaveis_tecnicos_ativo
  ON public.responsaveis_tecnicos (tenant_id, ativo);

-- Um contador só pode ser vinculado uma vez à mesma empresa
CREATE UNIQUE INDEX IF NOT EXISTS uq_company_responsaveis_company_responsavel
  ON public.company_responsaveis_tecnicos (company_id, responsavel_id);

-- Apenas um responsável principal por empresa
CREATE UNIQUE INDEX IF NOT EXISTS uq_company_responsaveis_principal
  ON public.company_responsaveis_tecnicos (company_id)
  WHERE principal = true;

CREATE INDEX IF NOT EXISTS idx_company_responsaveis_company
  ON public.company_responsaveis_tecnicos (company_id);

CREATE INDEX IF NOT EXISTS idx_company_responsaveis_responsavel
  ON public.company_responsaveis_tecnicos (responsavel_id);

-- ----------------------------------------------------------------------------
-- 4. Triggers
-- ----------------------------------------------------------------------------
-- updated_at automático
DROP TRIGGER IF EXISTS trg_responsaveis_tecnicos_updated_at ON public.responsaveis_tecnicos;
CREATE TRIGGER trg_responsaveis_tecnicos_updated_at
  BEFORE UPDATE ON public.responsaveis_tecnicos
  FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

DROP TRIGGER IF EXISTS trg_company_responsaveis_updated_at ON public.company_responsaveis_tecnicos;
CREATE TRIGGER trg_company_responsaveis_updated_at
  BEFORE UPDATE ON public.company_responsaveis_tecnicos
  FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

-- Valida vínculo: responsável ativo e do mesmo escritório da empresa
CREATE OR REPLACE FUNCTION public.validate_company_responsavel_tecnico()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $$
DECLARE
  v_resp_ativo boolean;
  v_resp_tenant uuid;
  v_company_tenant uuid;
BEGIN
  SELECT ativo, tenant_id INTO v_resp_ativo, v_resp_tenant
  FROM public.responsaveis_tecnicos
  WHERE id = NEW.responsavel_id;

  IF v_resp_tenant IS NULL THEN
    RAISE EXCEPTION 'Responsável técnico não encontrado.';
  END IF;

  SELECT tenant_id INTO v_company_tenant
  FROM public.companies
  WHERE id = NEW.company_id;

  IF v_company_tenant IS NOT NULL AND v_company_tenant <> v_resp_tenant THEN
    RAISE EXCEPTION 'O responsável técnico pertence a outro escritório.';
  END IF;

  -- Só bloqueia em novos vínculos (INSERT) ou troca de responsável
  IF TG_OP = 'INSERT' OR (TG_OP = 'UPDATE' AND NEW.responsavel_id <> OLD.responsavel_id) THEN
    IF v_resp_ativo IS NOT TRUE THEN
      RAISE EXCEPTION 'Responsáveis técnicos inativos não podem ser vinculados a empresas.';
    END IF;
  END IF;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_validate_company_responsavel_tecnico ON public.company_responsaveis_tecnicos;
CREATE TRIGGER trg_validate_company_responsavel_tecnico
  BEFORE INSERT OR UPDATE ON public.company_responsaveis_tecnicos
  FOR EACH ROW EXECUTE FUNCTION public.validate_company_responsavel_tecnico();

-- ----------------------------------------------------------------------------
-- 5. RLS — isolamento por escritório (tenant)
-- ----------------------------------------------------------------------------
ALTER TABLE public.responsaveis_tecnicos ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.company_responsaveis_tecnicos ENABLE ROW LEVEL SECURITY;

-- responsaveis_tecnicos: leitura/escrita apenas do próprio escritório
DROP POLICY IF EXISTS "rt_select_tenant" ON public.responsaveis_tecnicos;
CREATE POLICY "rt_select_tenant" ON public.responsaveis_tecnicos
  FOR SELECT TO authenticated
  USING (
    public.is_super_admin(auth.uid())
    OR tenant_id = public.get_user_tenant_id(auth.uid())
  );

DROP POLICY IF EXISTS "rt_insert_tenant" ON public.responsaveis_tecnicos;
CREATE POLICY "rt_insert_tenant" ON public.responsaveis_tecnicos
  FOR INSERT TO authenticated
  WITH CHECK (
    public.is_super_admin(auth.uid())
    OR (
      tenant_id = public.get_user_tenant_id(auth.uid())
      AND (public.is_admin(auth.uid()) OR public.is_internal_user(auth.uid()))
    )
  );

DROP POLICY IF EXISTS "rt_update_tenant" ON public.responsaveis_tecnicos;
CREATE POLICY "rt_update_tenant" ON public.responsaveis_tecnicos
  FOR UPDATE TO authenticated
  USING (
    public.is_super_admin(auth.uid())
    OR (
      tenant_id = public.get_user_tenant_id(auth.uid())
      AND (public.is_admin(auth.uid()) OR public.is_internal_user(auth.uid()))
    )
  )
  WITH CHECK (
    public.is_super_admin(auth.uid())
    OR tenant_id = public.get_user_tenant_id(auth.uid())
  );

DROP POLICY IF EXISTS "rt_delete_tenant" ON public.responsaveis_tecnicos;
CREATE POLICY "rt_delete_tenant" ON public.responsaveis_tecnicos
  FOR DELETE TO authenticated
  USING (
    public.is_super_admin(auth.uid())
    OR (
      tenant_id = public.get_user_tenant_id(auth.uid())
      AND (public.is_admin(auth.uid()) OR public.is_internal_user(auth.uid()))
    )
  );

-- company_responsaveis_tecnicos: acesso pelo escritório da empresa
DROP POLICY IF EXISTS "crt_select_tenant" ON public.company_responsaveis_tecnicos;
CREATE POLICY "crt_select_tenant" ON public.company_responsaveis_tecnicos
  FOR SELECT TO authenticated
  USING (
    public.is_super_admin(auth.uid())
    OR public.can_access_company(auth.uid(), company_id)
    OR EXISTS (
      SELECT 1 FROM public.companies c
      WHERE c.id = company_id
        AND c.tenant_id IS NOT NULL
        AND c.tenant_id = public.get_user_tenant_id(auth.uid())
    )
  );

DROP POLICY IF EXISTS "crt_insert_tenant" ON public.company_responsaveis_tecnicos;
CREATE POLICY "crt_insert_tenant" ON public.company_responsaveis_tecnicos
  FOR INSERT TO authenticated
  WITH CHECK (
    public.is_super_admin(auth.uid())
    OR (
      (public.is_admin(auth.uid()) OR public.is_internal_user(auth.uid()))
      AND EXISTS (
        SELECT 1 FROM public.companies c
        WHERE c.id = company_id
          AND (c.tenant_id IS NULL OR c.tenant_id = public.get_user_tenant_id(auth.uid()))
      )
    )
  );

DROP POLICY IF EXISTS "crt_update_tenant" ON public.company_responsaveis_tecnicos;
CREATE POLICY "crt_update_tenant" ON public.company_responsaveis_tecnicos
  FOR UPDATE TO authenticated
  USING (
    public.is_super_admin(auth.uid())
    OR (
      (public.is_admin(auth.uid()) OR public.is_internal_user(auth.uid()))
      AND EXISTS (
        SELECT 1 FROM public.companies c
        WHERE c.id = company_id
          AND (c.tenant_id IS NULL OR c.tenant_id = public.get_user_tenant_id(auth.uid()))
      )
    )
  )
  WITH CHECK (
    public.is_super_admin(auth.uid())
    OR EXISTS (
      SELECT 1 FROM public.companies c
      WHERE c.id = company_id
        AND (c.tenant_id IS NULL OR c.tenant_id = public.get_user_tenant_id(auth.uid()))
    )
  );

DROP POLICY IF EXISTS "crt_delete_tenant" ON public.company_responsaveis_tecnicos;
CREATE POLICY "crt_delete_tenant" ON public.company_responsaveis_tecnicos
  FOR DELETE TO authenticated
  USING (
    public.is_super_admin(auth.uid())
    OR (
      (public.is_admin(auth.uid()) OR public.is_internal_user(auth.uid()))
      AND EXISTS (
        SELECT 1 FROM public.companies c
        WHERE c.id = company_id
          AND (c.tenant_id IS NULL OR c.tenant_id = public.get_user_tenant_id(auth.uid()))
      )
    )
  );

-- ----------------------------------------------------------------------------
-- 6. Permissões
-- ----------------------------------------------------------------------------
GRANT SELECT, INSERT, UPDATE, DELETE ON public.responsaveis_tecnicos TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.company_responsaveis_tecnicos TO authenticated;
GRANT ALL ON public.responsaveis_tecnicos TO service_role;
GRANT ALL ON public.company_responsaveis_tecnicos TO service_role;

-- ----------------------------------------------------------------------------
-- 7. Atualiza o schema cache do PostgREST
-- ----------------------------------------------------------------------------
NOTIFY pgrst, 'reload schema';
