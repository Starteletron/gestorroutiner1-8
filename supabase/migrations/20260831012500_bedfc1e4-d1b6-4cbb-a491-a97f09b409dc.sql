ALTER TABLE public.sales ADD COLUMN IF NOT EXISTS client_operation_id uuid;
ALTER TABLE public.stock_movements ADD COLUMN IF NOT EXISTS client_operation_id uuid;
ALTER TABLE public.pdv_deliveries ADD COLUMN IF NOT EXISTS client_operation_id uuid;
ALTER TABLE public.pdv_customers ADD COLUMN IF NOT EXISTS client_operation_id uuid;
ALTER TABLE public.sales ADD COLUMN IF NOT EXISTS nf_pendente boolean NOT NULL DEFAULT false;
ALTER TABLE public.sales ADD COLUMN IF NOT EXISTS offline_created_at timestamptz;

CREATE UNIQUE INDEX IF NOT EXISTS sales_client_operation_id_key ON public.sales(client_operation_id) WHERE client_operation_id IS NOT NULL;
CREATE UNIQUE INDEX IF NOT EXISTS stock_movements_client_operation_id_key ON public.stock_movements(client_operation_id) WHERE client_operation_id IS NOT NULL;
CREATE UNIQUE INDEX IF NOT EXISTS pdv_deliveries_client_operation_id_key ON public.pdv_deliveries(client_operation_id) WHERE client_operation_id IS NOT NULL;
CREATE UNIQUE INDEX IF NOT EXISTS pdv_customers_client_operation_id_key ON public.pdv_customers(client_operation_id) WHERE client_operation_id IS NOT NULL;

CREATE INDEX IF NOT EXISTS products_company_updated_at_idx ON public.products(company_id, updated_at);
CREATE INDEX IF NOT EXISTS pdv_customers_company_updated_at_idx ON public.pdv_customers(company_id, updated_at);

CREATE TABLE IF NOT EXISTS public.pdv_sync_conflicts (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id uuid NOT NULL,
  branch_id uuid,
  device_id text,
  operation_type text NOT NULL,
  client_operation_id uuid,
  reason text NOT NULL,
  details text,
  payload jsonb NOT NULL DEFAULT '{}'::jsonb,
  status text NOT NULL DEFAULT 'aberto',
  resolution text,
  resolved_by uuid,
  resolved_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

GRANT SELECT, INSERT, UPDATE, DELETE ON public.pdv_sync_conflicts TO authenticated;
GRANT ALL ON public.pdv_sync_conflicts TO service_role;

ALTER TABLE public.pdv_sync_conflicts ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Company members can view sync conflicts"
ON public.pdv_sync_conflicts FOR SELECT TO authenticated
USING (public.can_access_company(auth.uid(), company_id));

CREATE POLICY "Company members can create sync conflicts"
ON public.pdv_sync_conflicts FOR INSERT TO authenticated
WITH CHECK (public.can_access_company(auth.uid(), company_id));

CREATE POLICY "Company members can update sync conflicts"
ON public.pdv_sync_conflicts FOR UPDATE TO authenticated
USING (public.can_access_company(auth.uid(), company_id))
WITH CHECK (public.can_access_company(auth.uid(), company_id));

CREATE POLICY "Company members can delete sync conflicts"
ON public.pdv_sync_conflicts FOR DELETE TO authenticated
USING (public.can_access_company(auth.uid(), company_id));

CREATE INDEX IF NOT EXISTS pdv_sync_conflicts_company_status_idx ON public.pdv_sync_conflicts(company_id, status, created_at DESC);

CREATE TRIGGER update_pdv_sync_conflicts_updated_at
BEFORE UPDATE ON public.pdv_sync_conflicts
FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();