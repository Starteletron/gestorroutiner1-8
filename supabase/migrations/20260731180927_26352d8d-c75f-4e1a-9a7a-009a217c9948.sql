-- 1. Cost centers
CREATE TABLE public.cost_centers (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id uuid NOT NULL REFERENCES public.companies(id) ON DELETE CASCADE,
  nome text NOT NULL,
  codigo text,
  tipo text,
  ativo boolean NOT NULL DEFAULT true,
  created_by uuid,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.cost_centers TO authenticated;
GRANT ALL ON public.cost_centers TO service_role;
ALTER TABLE public.cost_centers ENABLE ROW LEVEL SECURITY;
CREATE POLICY "cost_centers_select" ON public.cost_centers FOR SELECT TO authenticated
  USING (public.can_access_company(auth.uid(), company_id));
CREATE POLICY "cost_centers_write" ON public.cost_centers FOR ALL TO authenticated
  USING (public.can_access_company(auth.uid(), company_id)) WITH CHECK (public.can_access_company(auth.uid(), company_id));
CREATE TRIGGER cost_centers_updated_at BEFORE UPDATE ON public.cost_centers
  FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();
CREATE INDEX idx_cost_centers_company ON public.cost_centers(company_id);

-- 2. Purchase financial categories (company_id NULL = default global list)
CREATE TABLE public.purchase_financial_categories (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id uuid REFERENCES public.companies(id) ON DELETE CASCADE,
  nome text NOT NULL,
  ativo boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.purchase_financial_categories TO authenticated;
GRANT ALL ON public.purchase_financial_categories TO service_role;
ALTER TABLE public.purchase_financial_categories ENABLE ROW LEVEL SECURITY;
CREATE POLICY "pfc_select" ON public.purchase_financial_categories FOR SELECT TO authenticated
  USING (company_id IS NULL OR public.can_access_company(auth.uid(), company_id));
CREATE POLICY "pfc_write" ON public.purchase_financial_categories FOR ALL TO authenticated
  USING (company_id IS NOT NULL AND public.can_access_company(auth.uid(), company_id))
  WITH CHECK (company_id IS NOT NULL AND public.can_access_company(auth.uid(), company_id));
CREATE TRIGGER pfc_updated_at BEFORE UPDATE ON public.purchase_financial_categories
  FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

INSERT INTO public.purchase_financial_categories (company_id, nome) VALUES
 (NULL,'Compra de mercadorias para revenda'),
 (NULL,'Compra de matérias-primas'),
 (NULL,'Compra de embalagens'),
 (NULL,'Material de uso e consumo'),
 (NULL,'Material de limpeza'),
 (NULL,'Material de escritório'),
 (NULL,'Manutenção de máquinas e equipamentos'),
 (NULL,'Aquisição de imobilizado'),
 (NULL,'Serviços de terceiros'),
 (NULL,'Despesas administrativas'),
 (NULL,'Despesas operacionais'),
 (NULL,'Fretes sobre compras'),
 (NULL,'Energia elétrica'),
 (NULL,'Gás de produção'),
 (NULL,'Marketing e publicidade'),
 (NULL,'Tecnologia e sistemas');

-- 3. Purchase item classification columns
ALTER TABLE public.purchase_items
  ADD COLUMN IF NOT EXISTS finalidade text,
  ADD COLUMN IF NOT EXISTS destino text,
  ADD COLUMN IF NOT EXISTS cost_center_id uuid REFERENCES public.cost_centers(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS financial_category_id uuid REFERENCES public.purchase_financial_categories(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS observacoes text;

ALTER TABLE public.purchases
  ADD COLUMN IF NOT EXISTS observacao_importacao text;

ALTER TABLE public.products
  ADD COLUMN IF NOT EXISTS tipo_item text NOT NULL DEFAULT 'revenda';

ALTER TABLE public.companies
  ADD COLUMN IF NOT EXISTS controlar_saldo_uso_consumo boolean NOT NULL DEFAULT false;

-- 4. Cost allocations (rateio)
CREATE TABLE public.purchase_item_cost_allocations (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  purchase_item_id uuid NOT NULL REFERENCES public.purchase_items(id) ON DELETE CASCADE,
  cost_center_id uuid NOT NULL REFERENCES public.cost_centers(id) ON DELETE CASCADE,
  percentual numeric NOT NULL DEFAULT 0,
  valor numeric NOT NULL DEFAULT 0,
  created_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.purchase_item_cost_allocations TO authenticated;
GRANT ALL ON public.purchase_item_cost_allocations TO service_role;
ALTER TABLE public.purchase_item_cost_allocations ENABLE ROW LEVEL SECURITY;
CREATE POLICY "pica_all" ON public.purchase_item_cost_allocations FOR ALL TO authenticated
  USING (EXISTS (SELECT 1 FROM public.purchase_items pi JOIN public.purchases p ON p.id = pi.purchase_id
                 WHERE pi.id = purchase_item_id AND public.can_access_company(auth.uid(), p.company_id)))
  WITH CHECK (EXISTS (SELECT 1 FROM public.purchase_items pi JOIN public.purchases p ON p.id = pi.purchase_id
                 WHERE pi.id = purchase_item_id AND public.can_access_company(auth.uid(), p.company_id)));
CREATE INDEX idx_pica_item ON public.purchase_item_cost_allocations(purchase_item_id);

-- 5. Classification memory
CREATE TABLE public.purchase_classification_memory (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id uuid NOT NULL REFERENCES public.companies(id) ON DELETE CASCADE,
  chave text NOT NULL,
  product_id uuid REFERENCES public.products(id) ON DELETE SET NULL,
  finalidade text,
  destino text,
  cost_center_id uuid REFERENCES public.cost_centers(id) ON DELETE SET NULL,
  financial_category_id uuid REFERENCES public.purchase_financial_categories(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (company_id, chave)
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.purchase_classification_memory TO authenticated;
GRANT ALL ON public.purchase_classification_memory TO service_role;
ALTER TABLE public.purchase_classification_memory ENABLE ROW LEVEL SECURITY;
CREATE POLICY "pcm_all" ON public.purchase_classification_memory FOR ALL TO authenticated
  USING (public.can_access_company(auth.uid(), company_id)) WITH CHECK (public.can_access_company(auth.uid(), company_id));
CREATE TRIGGER pcm_updated_at BEFORE UPDATE ON public.purchase_classification_memory
  FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

-- 6. Reclassification history
CREATE TABLE public.purchase_item_classification_history (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  purchase_item_id uuid NOT NULL REFERENCES public.purchase_items(id) ON DELETE CASCADE,
  finalidade_anterior text,
  finalidade_nova text,
  destino_anterior text,
  destino_novo text,
  cost_center_anterior uuid,
  cost_center_novo uuid,
  financial_category_anterior uuid,
  financial_category_nova uuid,
  justificativa text,
  estorno_realizado boolean NOT NULL DEFAULT false,
  changed_by uuid,
  created_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT ON public.purchase_item_classification_history TO authenticated;
GRANT ALL ON public.purchase_item_classification_history TO service_role;
ALTER TABLE public.purchase_item_classification_history ENABLE ROW LEVEL SECURITY;
CREATE POLICY "pich_select" ON public.purchase_item_classification_history FOR SELECT TO authenticated
  USING (EXISTS (SELECT 1 FROM public.purchase_items pi JOIN public.purchases p ON p.id = pi.purchase_id
                 WHERE pi.id = purchase_item_id AND public.can_access_company(auth.uid(), p.company_id)));
CREATE POLICY "pich_insert" ON public.purchase_item_classification_history FOR INSERT TO authenticated
  WITH CHECK (EXISTS (SELECT 1 FROM public.purchase_items pi JOIN public.purchases p ON p.id = pi.purchase_id
                 WHERE pi.id = purchase_item_id AND public.can_access_company(auth.uid(), p.company_id)));

-- 7. Fixed assets
CREATE TABLE public.fixed_assets (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id uuid NOT NULL REFERENCES public.companies(id) ON DELETE CASCADE,
  descricao text NOT NULL,
  fornecedor text,
  numero_nota text,
  data_aquisicao date,
  quantidade numeric NOT NULL DEFAULT 1,
  valor_unitario numeric NOT NULL DEFAULT 0,
  valor_total numeric NOT NULL DEFAULT 0,
  cost_center_id uuid REFERENCES public.cost_centers(id) ON DELETE SET NULL,
  purchase_id uuid REFERENCES public.purchases(id) ON DELETE SET NULL,
  purchase_item_id uuid REFERENCES public.purchase_items(id) ON DELETE SET NULL,
  localizacao text,
  observacoes text,
  status text NOT NULL DEFAULT 'ativo',
  created_by uuid,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.fixed_assets TO authenticated;
GRANT ALL ON public.fixed_assets TO service_role;
ALTER TABLE public.fixed_assets ENABLE ROW LEVEL SECURITY;
CREATE POLICY "fixed_assets_all" ON public.fixed_assets FOR ALL TO authenticated
  USING (public.can_access_company(auth.uid(), company_id)) WITH CHECK (public.can_access_company(auth.uid(), company_id));
CREATE TRIGGER fixed_assets_updated_at BEFORE UPDATE ON public.fixed_assets
  FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();
CREATE INDEX idx_fixed_assets_company ON public.fixed_assets(company_id);