-- 13º salário no Departamento Pessoal
-- Apenas estruturas novas: não altera registros existentes de competences/competence_tasks.

-- 1) Configuração por empresa (duas parcelas ou pagamento integral)
CREATE TABLE IF NOT EXISTS public.decimo_terceiro_config (
  company_id uuid PRIMARY KEY REFERENCES public.companies(id) ON DELETE CASCADE,
  modalidade text NOT NULL DEFAULT 'duas_parcelas'
    CHECK (modalidade IN ('duas_parcelas', 'integral')),
  mes_pagamento_integral integer NOT NULL DEFAULT 12
    CHECK (mes_pagamento_integral BETWEEN 1 AND 12),
  ativo boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

-- 2) Valores por colaborador (informados pelo escritório a partir da folha)
CREATE TABLE IF NOT EXISTS public.decimo_terceiro_colaboradores (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id uuid NOT NULL REFERENCES public.companies(id) ON DELETE CASCADE,
  ano integer NOT NULL,
  employee_id uuid NOT NULL REFERENCES public.employees(id) ON DELETE CASCADE,
  valor_primeira_parcela numeric(14,2),
  valor_segunda_parcela numeric(14,2),
  valor_integral numeric(14,2),
  situacao_pagamento text NOT NULL DEFAULT 'pendente'
    CHECK (situacao_pagamento IN ('pendente', 'pago')),
  observacao text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (company_id, ano, employee_id)
);

CREATE INDEX IF NOT EXISTS idx_decimo_colab_company_ano
  ON public.decimo_terceiro_colaboradores (company_id, ano);

-- 3) Trigger de updated_at
CREATE OR REPLACE FUNCTION public.set_decimo_terceiro_updated_at()
RETURNS trigger
LANGUAGE plpgsql
AS $$
BEGIN
  NEW.updated_at = now();
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_decimo_config_updated_at ON public.decimo_terceiro_config;
CREATE TRIGGER trg_decimo_config_updated_at
  BEFORE UPDATE ON public.decimo_terceiro_config
  FOR EACH ROW EXECUTE FUNCTION public.set_decimo_terceiro_updated_at();

DROP TRIGGER IF EXISTS trg_decimo_colab_updated_at ON public.decimo_terceiro_colaboradores;
CREATE TRIGGER trg_decimo_colab_updated_at
  BEFORE UPDATE ON public.decimo_terceiro_colaboradores
  FOR EACH ROW EXECUTE FUNCTION public.set_decimo_terceiro_updated_at();

-- 4) RLS e isolamento por escritório/empresa
ALTER TABLE public.decimo_terceiro_config ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.decimo_terceiro_colaboradores ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "decimo_config_select" ON public.decimo_terceiro_config;
CREATE POLICY "decimo_config_select" ON public.decimo_terceiro_config
  FOR SELECT TO authenticated
  USING (
    public.is_admin(auth.uid())
    OR public.is_super_admin(auth.uid())
    OR public.can_access_company(auth.uid(), company_id)
    OR (public.is_internal_user(auth.uid()) AND public.company_in_my_tenant(company_id))
  );

DROP POLICY IF EXISTS "decimo_config_write" ON public.decimo_terceiro_config;
CREATE POLICY "decimo_config_write" ON public.decimo_terceiro_config
  FOR ALL TO authenticated
  USING (
    public.is_admin(auth.uid())
    OR public.is_super_admin(auth.uid())
    OR (public.is_internal_user(auth.uid()) AND public.company_in_my_tenant(company_id))
  )
  WITH CHECK (
    public.is_admin(auth.uid())
    OR public.is_super_admin(auth.uid())
    OR (public.is_internal_user(auth.uid()) AND public.company_in_my_tenant(company_id))
  );

DROP POLICY IF EXISTS "decimo_colab_select" ON public.decimo_terceiro_colaboradores;
CREATE POLICY "decimo_colab_select" ON public.decimo_terceiro_colaboradores
  FOR SELECT TO authenticated
  USING (
    public.is_admin(auth.uid())
    OR public.is_super_admin(auth.uid())
    OR public.can_access_company(auth.uid(), company_id)
    OR (public.is_internal_user(auth.uid()) AND public.company_in_my_tenant(company_id))
  );

DROP POLICY IF EXISTS "decimo_colab_write" ON public.decimo_terceiro_colaboradores;
CREATE POLICY "decimo_colab_write" ON public.decimo_terceiro_colaboradores
  FOR ALL TO authenticated
  USING (
    public.is_admin(auth.uid())
    OR public.is_super_admin(auth.uid())
    OR (public.is_internal_user(auth.uid()) AND public.company_in_my_tenant(company_id))
  )
  WITH CHECK (
    public.is_admin(auth.uid())
    OR public.is_super_admin(auth.uid())
    OR (public.is_internal_user(auth.uid()) AND public.company_in_my_tenant(company_id))
  );

GRANT SELECT, INSERT, UPDATE, DELETE ON public.decimo_terceiro_config TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.decimo_terceiro_colaboradores TO authenticated;
