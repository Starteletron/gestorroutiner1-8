-- 1. Cenários fiscais
CREATE TABLE public.fiscal_scenarios (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id uuid NOT NULL REFERENCES public.companies(id) ON DELETE CASCADE,
  nome text NOT NULL,
  descricao text,
  tipos_atividade text[] NOT NULL DEFAULT '{}',
  ativo boolean NOT NULL DEFAULT true,
  created_by uuid,
  updated_by uuid,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX idx_fiscal_scenarios_company ON public.fiscal_scenarios(company_id);

GRANT SELECT, INSERT, UPDATE, DELETE ON public.fiscal_scenarios TO authenticated;
GRANT ALL ON public.fiscal_scenarios TO service_role;
ALTER TABLE public.fiscal_scenarios ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Ver cenarios da empresa" ON public.fiscal_scenarios
  FOR SELECT TO authenticated USING (public.can_access_company(auth.uid(), company_id));
CREATE POLICY "Gerenciar cenarios da empresa" ON public.fiscal_scenarios
  FOR ALL TO authenticated
  USING (public.can_manage_company_fiscal(auth.uid(), company_id))
  WITH CHECK (public.can_manage_company_fiscal(auth.uid(), company_id));

-- 2. Regras fiscais
CREATE TABLE public.fiscal_rules (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  scenario_id uuid NOT NULL REFERENCES public.fiscal_scenarios(id) ON DELETE CASCADE,
  tax_type text NOT NULL CHECK (tax_type IN ('cfop','icms','icms_st','ipi','pis','cofins','difal','fcp','ibs_cbs','ibpt')),
  ncm text,
  product_id uuid REFERENCES public.products(id) ON DELETE CASCADE,
  uf text,
  is_general_rule boolean NOT NULL DEFAULT false,
  priority integer NOT NULL DEFAULT 0,
  ativo boolean NOT NULL DEFAULT true,
  params jsonb NOT NULL DEFAULT '{}'::jsonb,
  created_by uuid,
  updated_by uuid,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX idx_fiscal_rules_scenario ON public.fiscal_rules(scenario_id, tax_type);
CREATE INDEX idx_fiscal_rules_lookup ON public.fiscal_rules(scenario_id, tax_type, ncm, uf);
CREATE UNIQUE INDEX uq_fiscal_rules_target ON public.fiscal_rules(
  scenario_id, tax_type,
  COALESCE(product_id, '00000000-0000-0000-0000-000000000000'::uuid),
  COALESCE(ncm, ''),
  COALESCE(uf, ''),
  is_general_rule
);

GRANT SELECT, INSERT, UPDATE, DELETE ON public.fiscal_rules TO authenticated;
GRANT ALL ON public.fiscal_rules TO service_role;
ALTER TABLE public.fiscal_rules ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Ver regras fiscais" ON public.fiscal_rules
  FOR SELECT TO authenticated USING (EXISTS (
    SELECT 1 FROM public.fiscal_scenarios s
    WHERE s.id = fiscal_rules.scenario_id AND public.can_access_company(auth.uid(), s.company_id)
  ));
CREATE POLICY "Gerenciar regras fiscais" ON public.fiscal_rules
  FOR ALL TO authenticated
  USING (EXISTS (
    SELECT 1 FROM public.fiscal_scenarios s
    WHERE s.id = fiscal_rules.scenario_id AND public.can_manage_company_fiscal(auth.uid(), s.company_id)
  ))
  WITH CHECK (EXISTS (
    SELECT 1 FROM public.fiscal_scenarios s
    WHERE s.id = fiscal_rules.scenario_id AND public.can_manage_company_fiscal(auth.uid(), s.company_id)
  ));

-- 3. Auditoria
CREATE TABLE public.fiscal_rule_audit (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  rule_id uuid,
  scenario_id uuid,
  tax_type text,
  acao text NOT NULL,
  params_anterior jsonb,
  params_novo jsonb,
  user_id uuid,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX idx_fiscal_rule_audit_scenario ON public.fiscal_rule_audit(scenario_id, created_at DESC);

GRANT SELECT ON public.fiscal_rule_audit TO authenticated;
GRANT ALL ON public.fiscal_rule_audit TO service_role;
ALTER TABLE public.fiscal_rule_audit ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Ver auditoria fiscal" ON public.fiscal_rule_audit
  FOR SELECT TO authenticated USING (EXISTS (
    SELECT 1 FROM public.fiscal_scenarios s
    WHERE s.id = fiscal_rule_audit.scenario_id AND public.can_access_company(auth.uid(), s.company_id)
  ));

-- 4. Prioridade automática + updated_at
CREATE OR REPLACE FUNCTION public.fiscal_rules_set_priority()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = public
AS $$
BEGIN
  NEW.priority :=
    CASE
      WHEN NEW.product_id IS NOT NULL AND NEW.uf IS NOT NULL THEN 60
      WHEN NEW.ncm IS NOT NULL AND NEW.uf IS NOT NULL THEN 50
      WHEN NEW.product_id IS NOT NULL THEN 40
      WHEN NEW.ncm IS NOT NULL THEN 30
      WHEN NEW.is_general_rule AND NEW.uf IS NOT NULL THEN 20
      WHEN NEW.is_general_rule THEN 10
      ELSE 0
    END;
  NEW.updated_at := now();
  RETURN NEW;
END;
$$;

CREATE TRIGGER trg_fiscal_rules_priority
  BEFORE INSERT OR UPDATE ON public.fiscal_rules
  FOR EACH ROW EXECUTE FUNCTION public.fiscal_rules_set_priority();

CREATE TRIGGER trg_fiscal_scenarios_updated_at
  BEFORE UPDATE ON public.fiscal_scenarios
  FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

-- 5. Gatilho de auditoria
CREATE OR REPLACE FUNCTION public.fiscal_rules_audit()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF TG_OP = 'INSERT' THEN
    INSERT INTO public.fiscal_rule_audit(rule_id, scenario_id, tax_type, acao, params_anterior, params_novo, user_id)
    VALUES (NEW.id, NEW.scenario_id, NEW.tax_type, 'criacao', NULL, NEW.params, auth.uid());
    RETURN NEW;
  ELSIF TG_OP = 'UPDATE' THEN
    INSERT INTO public.fiscal_rule_audit(rule_id, scenario_id, tax_type, acao, params_anterior, params_novo, user_id)
    VALUES (NEW.id, NEW.scenario_id, NEW.tax_type, 'alteracao', OLD.params, NEW.params, auth.uid());
    RETURN NEW;
  ELSE
    INSERT INTO public.fiscal_rule_audit(rule_id, scenario_id, tax_type, acao, params_anterior, params_novo, user_id)
    VALUES (OLD.id, OLD.scenario_id, OLD.tax_type, 'exclusao', OLD.params, NULL, auth.uid());
    RETURN OLD;
  END IF;
END;
$$;

CREATE TRIGGER trg_fiscal_rules_audit
  AFTER INSERT OR UPDATE OR DELETE ON public.fiscal_rules
  FOR EACH ROW EXECUTE FUNCTION public.fiscal_rules_audit();