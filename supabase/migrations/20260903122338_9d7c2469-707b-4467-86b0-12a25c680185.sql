CREATE TABLE IF NOT EXISTS public.inbound_invoices (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id uuid NOT NULL REFERENCES public.companies(id) ON DELETE CASCADE,
  spedy_id text,
  access_key text NOT NULL,
  numero text,
  serie text,
  emitente_nome text,
  emitente_cnpj text,
  emissao timestamptz,
  valor_total numeric DEFAULT 0,
  status text,
  manifestation_status text,
  is_complete boolean NOT NULL DEFAULT false,
  xml_url text,
  pdf_url text,
  purchase_id uuid REFERENCES public.purchases(id) ON DELETE SET NULL,
  payload jsonb,
  eventos jsonb NOT NULL DEFAULT '[]'::jsonb,
  imported_at timestamptz,
  synced_at timestamptz NOT NULL DEFAULT now(),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (company_id, access_key)
);

GRANT SELECT, INSERT, UPDATE, DELETE ON public.inbound_invoices TO authenticated;
GRANT ALL ON public.inbound_invoices TO service_role;

ALTER TABLE public.inbound_invoices ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Company members manage inbound invoices" ON public.inbound_invoices;
CREATE POLICY "Company members manage inbound invoices"
ON public.inbound_invoices FOR ALL TO authenticated
USING (public.can_access_company(auth.uid(), company_id))
WITH CHECK (public.can_access_company(auth.uid(), company_id));

CREATE INDEX IF NOT EXISTS idx_inbound_invoices_company_emissao ON public.inbound_invoices (company_id, emissao DESC);
CREATE INDEX IF NOT EXISTS idx_inbound_invoices_spedy_id ON public.inbound_invoices (spedy_id);

DROP TRIGGER IF EXISTS update_inbound_invoices_updated_at ON public.inbound_invoices;
CREATE TRIGGER update_inbound_invoices_updated_at
BEFORE UPDATE ON public.inbound_invoices
FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();