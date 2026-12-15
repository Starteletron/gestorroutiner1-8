
-- Extend fiscal_invoices for NF-e/NFC-e support
ALTER TABLE public.fiscal_invoices
  ADD COLUMN IF NOT EXISTS series text,
  ADD COLUMN IF NOT EXISTS access_key text,
  ADD COLUMN IF NOT EXISTS operation_type text,
  ADD COLUMN IF NOT EXISTS destination text,
  ADD COLUMN IF NOT EXISTS presence_type text,
  ADD COLUMN IF NOT EXISTS operation_nature text,
  ADD COLUMN IF NOT EXISTS is_final_customer boolean DEFAULT true,
  ADD COLUMN IF NOT EXISTS cfop text,
  ADD COLUMN IF NOT EXISTS payment_method text,
  ADD COLUMN IF NOT EXISTS icms_amount numeric,
  ADD COLUMN IF NOT EXISTS pis_amount numeric,
  ADD COLUMN IF NOT EXISTS cofins_amount numeric,
  ADD COLUMN IF NOT EXISTS receiver_address jsonb,
  ADD COLUMN IF NOT EXISTS items jsonb,
  ADD COLUMN IF NOT EXISTS payments jsonb,
  ADD COLUMN IF NOT EXISTS rejection_reason text,
  ADD COLUMN IF NOT EXISTS last_error_payload jsonb,
  ADD COLUMN IF NOT EXISTS authorized_protocol text;

-- Extend fiscal_settings for NF-e/NFC-e + webhook tracking
ALTER TABLE public.fiscal_settings
  ADD COLUMN IF NOT EXISTS nfe_serie text DEFAULT '1',
  ADD COLUMN IF NOT EXISTS nfe_proximo_numero integer,
  ADD COLUMN IF NOT EXISTS nfce_serie text DEFAULT '1',
  ADD COLUMN IF NOT EXISTS nfce_token_id text,
  ADD COLUMN IF NOT EXISTS nfce_csc text,
  ADD COLUMN IF NOT EXISTS webhook_id_spedy text,
  ADD COLUMN IF NOT EXISTS default_cfop_interno text DEFAULT '5102',
  ADD COLUMN IF NOT EXISTS default_cfop_interestadual text DEFAULT '6102',
  ADD COLUMN IF NOT EXISTS default_icms_origin integer DEFAULT 0,
  ADD COLUMN IF NOT EXISTS default_icms_cst text,
  ADD COLUMN IF NOT EXISTS default_icms_csosn text DEFAULT '400',
  ADD COLUMN IF NOT EXISTS default_pis_cst text DEFAULT '7',
  ADD COLUMN IF NOT EXISTS default_cofins_cst text DEFAULT '7';

-- fiscal_products: reusable tax-aware product catalog
CREATE TABLE IF NOT EXISTS public.fiscal_products (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL,
  company_id uuid,
  code text NOT NULL,
  description text NOT NULL,
  ncm text,
  cfop text,
  unit text DEFAULT 'UN',
  unit_amount numeric DEFAULT 0,
  icms_origin integer DEFAULT 0,
  icms_cst text,
  icms_csosn text,
  icms_rate numeric,
  pis_cst text,
  pis_rate numeric,
  cofins_cst text,
  cofins_rate numeric,
  invoice_model text NOT NULL DEFAULT 'productInvoice',
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE public.fiscal_products ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Tenant members read fiscal_products"
  ON public.fiscal_products FOR SELECT
  USING (tenant_id = public.get_user_tenant_id(auth.uid()));

CREATE POLICY "Tenant members insert fiscal_products"
  ON public.fiscal_products FOR INSERT
  WITH CHECK (tenant_id = public.get_user_tenant_id(auth.uid()));

CREATE POLICY "Tenant members update fiscal_products"
  ON public.fiscal_products FOR UPDATE
  USING (tenant_id = public.get_user_tenant_id(auth.uid()));

CREATE POLICY "Tenant members delete fiscal_products"
  ON public.fiscal_products FOR DELETE
  USING (tenant_id = public.get_user_tenant_id(auth.uid()));

CREATE TRIGGER trg_fiscal_products_updated_at
  BEFORE UPDATE ON public.fiscal_products
  FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

-- Storage bucket for fiscal PDFs/XMLs
INSERT INTO storage.buckets (id, name, public)
VALUES ('fiscal-documents', 'fiscal-documents', true)
ON CONFLICT (id) DO NOTHING;

CREATE POLICY "Public read fiscal-documents"
  ON storage.objects FOR SELECT
  USING (bucket_id = 'fiscal-documents');

CREATE POLICY "Auth users upload fiscal-documents"
  ON storage.objects FOR INSERT
  WITH CHECK (bucket_id = 'fiscal-documents' AND auth.role() = 'authenticated');
