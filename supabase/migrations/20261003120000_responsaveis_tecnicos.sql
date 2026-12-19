-- ============================================================
-- Responsáveis Técnicos (Contadores) e vínculo com empresas
-- ============================================================

-- 1) Cadastro central de responsáveis técnicos por escritório (tenant)
CREATE TABLE IF NOT EXISTS public.responsaveis_tecnicos (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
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

CREATE INDEX IF NOT EXISTS idx_responsaveis_tecnicos_tenant ON public.responsaveis_tecnicos(tenant_id);

-- Evita cadastros duplicados de contadores no mesmo escritório (CPF e CRC normalizados)
CREATE UNIQUE INDEX IF NOT EXISTS uq_responsaveis_tecnicos_tenant_cpf
  ON public.responsaveis_tecnicos (tenant_id, regexp_replace(cpf, '\D', '', 'g'));

CREATE UNIQUE INDEX IF NOT EXISTS uq_responsaveis_tecnicos_tenant_crc
  ON public.responsaveis_tecnicos (
    tenant_id,
    upper(crc_uf),
    upper(regexp_replace(crc_numero, '[^A-Za-z0-9]', '', 'g'))
  );

-- 2) Vínculo N:N entre empresas e responsáveis técnicos
CREATE TABLE IF NOT EXISTS public.company_responsaveis_tecnicos (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  company_id UUID NOT NULL REFERENCES public.companies(id) ON DELETE CASCADE,
  responsavel_id UUID NOT NULL REFERENCES public.responsaveis_tecnicos(id) ON DELETE CASCADE,
  principal BOOLEAN NOT NULL DEFAULT false,
  funcao TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  CONSTRAINT uq_company_responsavel UNIQUE (company_id, responsavel_id)
);

CREATE INDEX IF NOT EXISTS idx_company_responsaveis_company ON public.company_responsaveis_tecnicos(company_id);
CREATE INDEX IF NOT EXISTS idx_company_responsaveis_responsavel ON public.company_responsaveis_tecnicos(responsavel_id);

-- Apenas um responsável principal por empresa
CREATE UNIQUE INDEX IF NOT EXISTS uq_company_responsavel_principal
  ON public.company_responsaveis_tecnicos (company_id)
  WHERE principal = true;

-- 3) Triggers de updated_at
DROP TRIGGER IF EXISTS update_responsaveis_tecnicos_updated_at ON public.responsaveis_tecnicos;
CREATE TRIGGER update_responsaveis_tecnicos_updated_at
  BEFORE UPDATE ON public.responsaveis_tecnicos
  FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

DROP TRIGGER IF EXISTS update_company_responsaveis_tecnicos_updated_at ON public.company_responsaveis_tecnicos;
CREATE TRIGGER update_company_responsaveis_tecnicos_updated_at
  BEFORE UPDATE ON public.company_responsaveis_tecnicos
  FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

-- 4) Impede vincular responsável inativo a novas empresas
CREATE OR REPLACE FUNCTION public.check_responsavel_tecnico_ativo()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $$
DECLARE
  v_ativo boolean;
BEGIN
  SELECT ativo INTO v_ativo FROM public.responsaveis_tecnicos WHERE id = NEW.responsavel_id;
  IF v_ativo IS DISTINCT FROM true THEN
    RAISE EXCEPTION 'Não é possível vincular um responsável técnico inativo a uma empresa.';
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_check_responsavel_tecnico_ativo ON public.company_responsaveis_tecnicos;
CREATE TRIGGER trg_check_responsavel_tecnico_ativo
  BEFORE INSERT OR UPDATE OF responsavel_id ON public.company_responsaveis_tecnicos
  FOR EACH ROW EXECUTE FUNCTION public.check_responsavel_tecnico_ativo();

-- 5) RLS
ALTER TABLE public.responsaveis_tecnicos ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.company_responsaveis_tecnicos ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Tenant users can view responsaveis tecnicos" ON public.responsaveis_tecnicos;
CREATE POLICY "Tenant users can view responsaveis tecnicos"
  ON public.responsaveis_tecnicos
  FOR SELECT
  USING (
    public.is_super_admin(auth.uid())
    OR tenant_id = public.get_user_tenant_id(auth.uid())
  );

DROP POLICY IF EXISTS "Tenant staff can manage responsaveis tecnicos" ON public.responsaveis_tecnicos;
CREATE POLICY "Tenant staff can manage responsaveis tecnicos"
  ON public.responsaveis_tecnicos
  FOR ALL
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

DROP POLICY IF EXISTS "Company users can view responsaveis tecnicos links" ON public.company_responsaveis_tecnicos;
CREATE POLICY "Company users can view responsaveis tecnicos links"
  ON public.company_responsaveis_tecnicos
  FOR SELECT
  USING (
    public.is_super_admin(auth.uid())
    OR public.can_access_company(auth.uid(), company_id)
  );

DROP POLICY IF EXISTS "Tenant staff can manage responsaveis tecnicos links" ON public.company_responsaveis_tecnicos;
CREATE POLICY "Tenant staff can manage responsaveis tecnicos links"
  ON public.company_responsaveis_tecnicos
  FOR ALL
  USING (
    public.is_super_admin(auth.uid())
    OR (
      public.is_internal_user(auth.uid())
      AND EXISTS (
        SELECT 1 FROM public.companies c
        WHERE c.id = company_responsaveis_tecnicos.company_id
          AND c.tenant_id = public.get_user_tenant_id(auth.uid())
      )
    )
  )
  WITH CHECK (
    public.is_super_admin(auth.uid())
    OR (
      public.is_internal_user(auth.uid())
      AND EXISTS (
        SELECT 1 FROM public.companies c
        WHERE c.id = company_responsaveis_tecnicos.company_id
          AND c.tenant_id = public.get_user_tenant_id(auth.uid())
      )
    )
  );

-- 6) Permissões
GRANT SELECT, INSERT, UPDATE, DELETE ON public.responsaveis_tecnicos TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.company_responsaveis_tecnicos TO authenticated;
