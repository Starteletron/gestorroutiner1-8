
-- Sales: Spedy tracking columns
ALTER TABLE public.sales
  ADD COLUMN IF NOT EXISTS spedy_order_id TEXT,
  ADD COLUMN IF NOT EXISTS spedy_invoice_id TEXT,
  ADD COLUMN IF NOT EXISTS spedy_invoice_status TEXT,
  ADD COLUMN IF NOT EXISTS spedy_invoice_model TEXT,
  ADD COLUMN IF NOT EXISTS spedy_invoice_number TEXT,
  ADD COLUMN IF NOT EXISTS spedy_invoice_xml_url TEXT,
  ADD COLUMN IF NOT EXISTS spedy_invoice_pdf_url TEXT;

-- Integration logs
CREATE TABLE IF NOT EXISTS public.spedy_integration_logs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id UUID NOT NULL REFERENCES public.companies(id) ON DELETE CASCADE,
  sale_id UUID REFERENCES public.sales(id) ON DELETE SET NULL,
  endpoint TEXT NOT NULL,
  method TEXT NOT NULL DEFAULT 'POST',
  status_code INTEGER,
  request JSONB,
  response JSONB,
  error TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

GRANT SELECT ON public.spedy_integration_logs TO authenticated;
GRANT ALL ON public.spedy_integration_logs TO service_role;

ALTER TABLE public.spedy_integration_logs ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Company members can view spedy logs"
  ON public.spedy_integration_logs
  FOR SELECT
  TO authenticated
  USING (
    public.is_admin(auth.uid())
    OR public.is_internal_user(auth.uid())
    OR public.is_member_of_company_or_parent(auth.uid(), company_id)
  );

CREATE INDEX IF NOT EXISTS spedy_integration_logs_company_idx
  ON public.spedy_integration_logs(company_id, created_at DESC);
CREATE INDEX IF NOT EXISTS spedy_integration_logs_sale_idx
  ON public.spedy_integration_logs(sale_id);
