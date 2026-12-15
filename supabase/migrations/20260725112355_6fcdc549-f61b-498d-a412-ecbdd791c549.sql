
CREATE TABLE public.company_ibpt_integrations (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id uuid NOT NULL UNIQUE REFERENCES public.companies(id) ON DELETE CASCADE,
  ativo boolean NOT NULL DEFAULT false,
  token text,
  cnpj text,
  uf text,
  ultima_consulta_at timestamptz,
  versao text,
  chave text,
  vigencia_inicio date,
  vigencia_fim date,
  status text NOT NULL DEFAULT 'nao_configurado',
  status_mensagem text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

GRANT SELECT (id, company_id, ativo, cnpj, uf, ultima_consulta_at, versao, chave, vigencia_inicio, vigencia_fim, status, status_mensagem, created_at, updated_at) ON public.company_ibpt_integrations TO authenticated;
GRANT INSERT (company_id, ativo, cnpj, uf), UPDATE (ativo, cnpj, uf) ON public.company_ibpt_integrations TO authenticated;
GRANT ALL ON public.company_ibpt_integrations TO service_role;

ALTER TABLE public.company_ibpt_integrations ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Internal or company members can view ibpt integration"
ON public.company_ibpt_integrations FOR SELECT TO authenticated
USING (public.is_internal_user(auth.uid()) OR public.is_admin(auth.uid()) OR public.is_member_of_company_or_parent(auth.uid(), company_id));

CREATE POLICY "Internal or company members can insert ibpt integration"
ON public.company_ibpt_integrations FOR INSERT TO authenticated
WITH CHECK (public.is_internal_user(auth.uid()) OR public.is_admin(auth.uid()) OR public.is_member_of_company_or_parent(auth.uid(), company_id));

CREATE POLICY "Internal or company members can update ibpt integration"
ON public.company_ibpt_integrations FOR UPDATE TO authenticated
USING (public.is_internal_user(auth.uid()) OR public.is_admin(auth.uid()) OR public.is_member_of_company_or_parent(auth.uid(), company_id))
WITH CHECK (public.is_internal_user(auth.uid()) OR public.is_admin(auth.uid()) OR public.is_member_of_company_or_parent(auth.uid(), company_id));

CREATE TRIGGER update_company_ibpt_integrations_updated_at
BEFORE UPDATE ON public.company_ibpt_integrations
FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

CREATE TABLE public.product_ibpt_data (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  product_id uuid NOT NULL UNIQUE REFERENCES public.products(id) ON DELETE CASCADE,
  company_id uuid NOT NULL REFERENCES public.companies(id) ON DELETE CASCADE,
  ncm text,
  uf text,
  ex_code text DEFAULT '0',
  descricao text,
  nacional_percent numeric NOT NULL DEFAULT 0,
  importado_percent numeric NOT NULL DEFAULT 0,
  estadual_percent numeric NOT NULL DEFAULT 0,
  municipal_percent numeric NOT NULL DEFAULT 0,
  federal_percent_aplicado numeric NOT NULL DEFAULT 0,
  total_percent numeric NOT NULL DEFAULT 0,
  valor_unitario numeric NOT NULL DEFAULT 0,
  valor_aproximado numeric NOT NULL DEFAULT 0,
  valor_federal numeric NOT NULL DEFAULT 0,
  valor_estadual numeric NOT NULL DEFAULT 0,
  valor_municipal numeric NOT NULL DEFAULT 0,
  origem_codigo integer,
  origem_aplicada text,
  fonte text,
  chave text,
  versao text,
  vigencia_inicio date,
  vigencia_fim date,
  tipo text,
  ultima_consulta_at timestamptz NOT NULL DEFAULT now(),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

GRANT SELECT, INSERT, UPDATE, DELETE ON public.product_ibpt_data TO authenticated;
GRANT ALL ON public.product_ibpt_data TO service_role;

ALTER TABLE public.product_ibpt_data ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Members can view product ibpt data"
ON public.product_ibpt_data FOR SELECT TO authenticated
USING (public.is_internal_user(auth.uid()) OR public.is_admin(auth.uid()) OR public.is_member_of_company_or_parent(auth.uid(), company_id));

CREATE POLICY "Members can manage product ibpt data"
ON public.product_ibpt_data FOR ALL TO authenticated
USING (public.is_internal_user(auth.uid()) OR public.is_admin(auth.uid()) OR public.is_member_of_company_or_parent(auth.uid(), company_id))
WITH CHECK (public.is_internal_user(auth.uid()) OR public.is_admin(auth.uid()) OR public.is_member_of_company_or_parent(auth.uid(), company_id));

CREATE TRIGGER update_product_ibpt_data_updated_at
BEFORE UPDATE ON public.product_ibpt_data
FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

CREATE TABLE public.product_ibpt_query_history (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  product_id uuid REFERENCES public.products(id) ON DELETE CASCADE,
  company_id uuid NOT NULL REFERENCES public.companies(id) ON DELETE CASCADE,
  user_id uuid,
  ncm text,
  uf text,
  ex_code text,
  origem_codigo integer,
  origem_aplicada text,
  valor_unitario numeric,
  nacional_percent numeric,
  importado_percent numeric,
  estadual_percent numeric,
  municipal_percent numeric,
  total_percent numeric,
  valor_aproximado numeric,
  versao text,
  chave text,
  fonte text,
  vigencia_inicio date,
  vigencia_fim date,
  sucesso boolean NOT NULL DEFAULT false,
  resultado text,
  erro_mensagem text,
  request_payload jsonb,
  response_payload jsonb,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX idx_product_ibpt_history_product ON public.product_ibpt_query_history(product_id, created_at DESC);

GRANT SELECT ON public.product_ibpt_query_history TO authenticated;
GRANT ALL ON public.product_ibpt_query_history TO service_role;

ALTER TABLE public.product_ibpt_query_history ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Members can view product ibpt history"
ON public.product_ibpt_query_history FOR SELECT TO authenticated
USING (public.is_internal_user(auth.uid()) OR public.is_admin(auth.uid()) OR public.is_member_of_company_or_parent(auth.uid(), company_id));
