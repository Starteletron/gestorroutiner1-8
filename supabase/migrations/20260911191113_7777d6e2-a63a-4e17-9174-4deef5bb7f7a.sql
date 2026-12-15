CREATE TABLE public.company_commercial_contracts (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id uuid NOT NULL REFERENCES public.companies(id) ON DELETE CASCADE,
  contract_number text NOT NULL,
  title text NOT NULL,
  contract_type text NOT NULL CHECK (contract_type IN ('compra','venda','convenio')),
  counterparty_type text NOT NULL DEFAULT 'cliente' CHECK (counterparty_type IN ('cliente','fornecedor')),
  customer_id uuid REFERENCES public.pdv_customers(id) ON DELETE SET NULL,
  counterparty_name text NOT NULL,
  counterparty_document text,
  responsible_name text,
  start_date date NOT NULL,
  end_date date,
  auto_renew boolean NOT NULL DEFAULT false,
  status text NOT NULL DEFAULT 'rascunho' CHECK (status IN ('rascunho','ativo','suspenso','encerrado','cancelado')),
  payment_term_days integer NOT NULL DEFAULT 0 CHECK (payment_term_days BETWEEN 0 AND 3650),
  expected_payment_method text,
  payment_condition text,
  installments integer NOT NULL DEFAULT 1 CHECK (installments BETWEEN 1 AND 120),
  subtotal numeric(14,2) NOT NULL DEFAULT 0 CHECK (subtotal >= 0),
  discount numeric(14,2) NOT NULL DEFAULT 0 CHECK (discount >= 0),
  surcharge numeric(14,2) NOT NULL DEFAULT 0 CHECK (surcharge >= 0),
  total numeric(14,2) NOT NULL DEFAULT 0 CHECK (total >= 0),
  notes text,
  document_path text,
  document_name text,
  document_mime_type text,
  created_by uuid,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (company_id, contract_number),
  CHECK (end_date IS NULL OR end_date >= start_date),
  CHECK (discount <= subtotal + surcharge)
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.company_commercial_contracts TO authenticated;
GRANT ALL ON public.company_commercial_contracts TO service_role;
ALTER TABLE public.company_commercial_contracts ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Authorized users can view company commercial contracts" ON public.company_commercial_contracts FOR SELECT TO authenticated USING (public.can_access_company(auth.uid(), company_id) OR public.is_internal_user(auth.uid()));
CREATE POLICY "Authorized users can create company commercial contracts" ON public.company_commercial_contracts FOR INSERT TO authenticated WITH CHECK (public.can_access_company(auth.uid(), company_id) OR public.is_internal_user(auth.uid()));
CREATE POLICY "Authorized users can update company commercial contracts" ON public.company_commercial_contracts FOR UPDATE TO authenticated USING (public.can_access_company(auth.uid(), company_id) OR public.is_internal_user(auth.uid())) WITH CHECK (public.can_access_company(auth.uid(), company_id) OR public.is_internal_user(auth.uid()));
CREATE POLICY "Authorized users can delete draft company commercial contracts" ON public.company_commercial_contracts FOR DELETE TO authenticated USING ((public.can_access_company(auth.uid(), company_id) OR public.is_internal_user(auth.uid())) AND status = 'rascunho');

CREATE TABLE public.company_commercial_contract_items (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  contract_id uuid NOT NULL REFERENCES public.company_commercial_contracts(id) ON DELETE CASCADE,
  company_id uuid NOT NULL REFERENCES public.companies(id) ON DELETE CASCADE,
  item_type text NOT NULL CHECK (item_type IN ('produto','servico')),
  product_id uuid REFERENCES public.products(id) ON DELETE RESTRICT,
  service_catalog_id uuid REFERENCES public.service_catalog(id) ON DELETE RESTRICT,
  item_name text NOT NULL,
  unit text NOT NULL DEFAULT 'UN',
  quantity numeric(14,3) NOT NULL CHECK (quantity > 0),
  unit_price numeric(14,2) NOT NULL CHECK (unit_price >= 0),
  discount numeric(14,2) NOT NULL DEFAULT 0 CHECK (discount >= 0),
  surcharge numeric(14,2) NOT NULL DEFAULT 0 CHECK (surcharge >= 0),
  total numeric(14,2) NOT NULL CHECK (total >= 0),
  executed_quantity numeric(14,3) NOT NULL DEFAULT 0 CHECK (executed_quantity >= 0),
  notes text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CHECK ((item_type = 'produto' AND product_id IS NOT NULL AND service_catalog_id IS NULL) OR (item_type = 'servico' AND service_catalog_id IS NOT NULL AND product_id IS NULL)),
  CHECK (discount <= (quantity * unit_price) + surcharge),
  CHECK (executed_quantity <= quantity)
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.company_commercial_contract_items TO authenticated;
GRANT ALL ON public.company_commercial_contract_items TO service_role;
ALTER TABLE public.company_commercial_contract_items ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Authorized users can view commercial contract items" ON public.company_commercial_contract_items FOR SELECT TO authenticated USING (public.can_access_company(auth.uid(), company_id) OR public.is_internal_user(auth.uid()));
CREATE POLICY "Authorized users can create commercial contract items" ON public.company_commercial_contract_items FOR INSERT TO authenticated WITH CHECK (public.can_access_company(auth.uid(), company_id) OR public.is_internal_user(auth.uid()));
CREATE POLICY "Authorized users can update commercial contract items" ON public.company_commercial_contract_items FOR UPDATE TO authenticated USING (public.can_access_company(auth.uid(), company_id) OR public.is_internal_user(auth.uid())) WITH CHECK (public.can_access_company(auth.uid(), company_id) OR public.is_internal_user(auth.uid()));
CREATE POLICY "Authorized users can delete commercial contract items" ON public.company_commercial_contract_items FOR DELETE TO authenticated USING (public.can_access_company(auth.uid(), company_id) OR public.is_internal_user(auth.uid()));

CREATE TABLE public.company_contract_executions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  contract_id uuid NOT NULL REFERENCES public.company_commercial_contracts(id) ON DELETE RESTRICT,
  company_id uuid NOT NULL REFERENCES public.companies(id) ON DELETE CASCADE,
  operation_key uuid NOT NULL DEFAULT gen_random_uuid(),
  performed_at date NOT NULL DEFAULT CURRENT_DATE,
  due_date date NOT NULL,
  description text,
  subtotal numeric(14,2) NOT NULL DEFAULT 0 CHECK (subtotal >= 0),
  discount numeric(14,2) NOT NULL DEFAULT 0 CHECK (discount >= 0),
  surcharge numeric(14,2) NOT NULL DEFAULT 0 CHECK (surcharge >= 0),
  total numeric(14,2) NOT NULL CHECK (total > 0),
  installments integer NOT NULL DEFAULT 1 CHECK (installments BETWEEN 1 AND 120),
  sale_id uuid UNIQUE REFERENCES public.sales(id) ON DELETE SET NULL,
  created_by uuid,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (company_id, operation_key),
  CHECK (due_date >= performed_at),
  CHECK (discount <= subtotal + surcharge)
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.company_contract_executions TO authenticated;
GRANT ALL ON public.company_contract_executions TO service_role;
ALTER TABLE public.company_contract_executions ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Authorized users can view contract executions" ON public.company_contract_executions FOR SELECT TO authenticated USING (public.can_access_company(auth.uid(), company_id) OR public.is_internal_user(auth.uid()));
CREATE POLICY "Authorized users can create contract executions" ON public.company_contract_executions FOR INSERT TO authenticated WITH CHECK (public.can_access_company(auth.uid(), company_id) OR public.is_internal_user(auth.uid()));
CREATE POLICY "Authorized users can update contract executions" ON public.company_contract_executions FOR UPDATE TO authenticated USING (public.can_access_company(auth.uid(), company_id) OR public.is_internal_user(auth.uid())) WITH CHECK (public.can_access_company(auth.uid(), company_id) OR public.is_internal_user(auth.uid()));
CREATE POLICY "Authorized users can delete unbilled contract executions" ON public.company_contract_executions FOR DELETE TO authenticated USING ((public.can_access_company(auth.uid(), company_id) OR public.is_internal_user(auth.uid())) AND sale_id IS NULL);

CREATE TABLE public.company_contract_execution_items (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  execution_id uuid NOT NULL REFERENCES public.company_contract_executions(id) ON DELETE CASCADE,
  contract_item_id uuid NOT NULL REFERENCES public.company_commercial_contract_items(id) ON DELETE RESTRICT,
  company_id uuid NOT NULL REFERENCES public.companies(id) ON DELETE CASCADE,
  quantity numeric(14,3) NOT NULL CHECK (quantity > 0),
  unit_price numeric(14,2) NOT NULL CHECK (unit_price >= 0),
  discount numeric(14,2) NOT NULL DEFAULT 0 CHECK (discount >= 0),
  surcharge numeric(14,2) NOT NULL DEFAULT 0 CHECK (surcharge >= 0),
  total numeric(14,2) NOT NULL CHECK (total >= 0),
  created_at timestamptz NOT NULL DEFAULT now(),
  CHECK (discount <= (quantity * unit_price) + surcharge)
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.company_contract_execution_items TO authenticated;
GRANT ALL ON public.company_contract_execution_items TO service_role;
ALTER TABLE public.company_contract_execution_items ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Authorized users can view contract execution items" ON public.company_contract_execution_items FOR SELECT TO authenticated USING (public.can_access_company(auth.uid(), company_id) OR public.is_internal_user(auth.uid()));
CREATE POLICY "Authorized users can create contract execution items" ON public.company_contract_execution_items FOR INSERT TO authenticated WITH CHECK (public.can_access_company(auth.uid(), company_id) OR public.is_internal_user(auth.uid()));
CREATE POLICY "Authorized users can update contract execution items" ON public.company_contract_execution_items FOR UPDATE TO authenticated USING (public.can_access_company(auth.uid(), company_id) OR public.is_internal_user(auth.uid())) WITH CHECK (public.can_access_company(auth.uid(), company_id) OR public.is_internal_user(auth.uid()));
CREATE POLICY "Authorized users can delete contract execution items" ON public.company_contract_execution_items FOR DELETE TO authenticated USING (public.can_access_company(auth.uid(), company_id) OR public.is_internal_user(auth.uid()));

CREATE TABLE public.company_contract_history (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  contract_id uuid NOT NULL REFERENCES public.company_commercial_contracts(id) ON DELETE CASCADE,
  company_id uuid NOT NULL REFERENCES public.companies(id) ON DELETE CASCADE,
  action text NOT NULL,
  description text NOT NULL,
  metadata jsonb NOT NULL DEFAULT '{}'::jsonb,
  created_by uuid,
  created_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT ON public.company_contract_history TO authenticated;
GRANT ALL ON public.company_contract_history TO service_role;
ALTER TABLE public.company_contract_history ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Authorized users can view contract history" ON public.company_contract_history FOR SELECT TO authenticated USING (public.can_access_company(auth.uid(), company_id) OR public.is_internal_user(auth.uid()));
CREATE POLICY "Authorized users can create contract history" ON public.company_contract_history FOR INSERT TO authenticated WITH CHECK (public.can_access_company(auth.uid(), company_id) OR public.is_internal_user(auth.uid()));

ALTER TABLE public.sales ADD COLUMN contract_id uuid REFERENCES public.company_commercial_contracts(id) ON DELETE SET NULL;
ALTER TABLE public.sales ADD COLUMN contract_execution_id uuid UNIQUE REFERENCES public.company_contract_executions(id) ON DELETE SET NULL;

CREATE INDEX company_commercial_contracts_company_status_idx ON public.company_commercial_contracts(company_id, status);
CREATE INDEX company_commercial_contracts_counterparty_idx ON public.company_commercial_contracts(company_id, counterparty_name);
CREATE INDEX company_commercial_contracts_dates_idx ON public.company_commercial_contracts(company_id, start_date, end_date);
CREATE INDEX company_contract_items_contract_idx ON public.company_commercial_contract_items(contract_id);
CREATE INDEX company_contract_executions_contract_date_idx ON public.company_contract_executions(contract_id, performed_at DESC);
CREATE INDEX company_contract_executions_due_idx ON public.company_contract_executions(company_id, due_date);
CREATE INDEX company_contract_execution_items_execution_idx ON public.company_contract_execution_items(execution_id);
CREATE INDEX company_contract_history_contract_idx ON public.company_contract_history(contract_id, created_at DESC);

CREATE TRIGGER set_company_commercial_contracts_updated_at BEFORE UPDATE ON public.company_commercial_contracts FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();
CREATE TRIGGER set_company_commercial_contract_items_updated_at BEFORE UPDATE ON public.company_commercial_contract_items FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

CREATE POLICY "Authorized users can upload contract documents" ON storage.objects FOR INSERT TO authenticated WITH CHECK (bucket_id = 'contract-documents' AND public.can_access_company(auth.uid(), ((storage.foldername(name))[1])::uuid));
CREATE POLICY "Authorized users can view contract documents" ON storage.objects FOR SELECT TO authenticated USING (bucket_id = 'contract-documents' AND public.can_access_company(auth.uid(), ((storage.foldername(name))[1])::uuid));
CREATE POLICY "Authorized users can update contract documents" ON storage.objects FOR UPDATE TO authenticated USING (bucket_id = 'contract-documents' AND public.can_access_company(auth.uid(), ((storage.foldername(name))[1])::uuid)) WITH CHECK (bucket_id = 'contract-documents' AND public.can_access_company(auth.uid(), ((storage.foldername(name))[1])::uuid));
CREATE POLICY "Authorized users can delete contract documents" ON storage.objects FOR DELETE TO authenticated USING (bucket_id = 'contract-documents' AND public.can_access_company(auth.uid(), ((storage.foldername(name))[1])::uuid));