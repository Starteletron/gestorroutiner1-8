-- 1) Catálogo de serviços
CREATE TABLE public.service_catalog (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  company_id UUID NOT NULL REFERENCES public.companies(id) ON DELETE CASCADE,
  code TEXT,
  name TEXT NOT NULL,
  default_description TEXT,
  federal_service_code TEXT,
  city_service_code TEXT,
  cnae_code TEXT,
  nbs_code TEXT,
  national_taxation_code TEXT,
  iss_rate NUMERIC NOT NULL DEFAULT 0,
  taxation_type TEXT NOT NULL DEFAULT 'taxationInMunicipality',
  tax_location TEXT NOT NULL DEFAULT 'companyMunicipality',
  iss_withheld BOOLEAN NOT NULL DEFAULT false,
  ir_rate NUMERIC NOT NULL DEFAULT 0,
  ir_withheld BOOLEAN NOT NULL DEFAULT false,
  pis_rate NUMERIC NOT NULL DEFAULT 0,
  pis_withheld BOOLEAN NOT NULL DEFAULT false,
  cofins_rate NUMERIC NOT NULL DEFAULT 0,
  cofins_withheld BOOLEAN NOT NULL DEFAULT false,
  csll_rate NUMERIC NOT NULL DEFAULT 0,
  csll_withheld BOOLEAN NOT NULL DEFAULT false,
  inss_rate NUMERIC NOT NULL DEFAULT 0,
  inss_withheld BOOLEAN NOT NULL DEFAULT false,
  cst_pis_cofins TEXT,
  suggested_amount NUMERIC,
  active BOOLEAN NOT NULL DEFAULT true,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

GRANT SELECT, INSERT, UPDATE, DELETE ON public.service_catalog TO authenticated;
GRANT ALL ON public.service_catalog TO service_role;

ALTER TABLE public.service_catalog ENABLE ROW LEVEL SECURITY;

CREATE POLICY "service_catalog_select" ON public.service_catalog
  FOR SELECT TO authenticated
  USING (public.can_access_company(auth.uid(), company_id));

CREATE POLICY "service_catalog_insert" ON public.service_catalog
  FOR INSERT TO authenticated
  WITH CHECK (public.can_access_company(auth.uid(), company_id));

CREATE POLICY "service_catalog_update" ON public.service_catalog
  FOR UPDATE TO authenticated
  USING (public.can_access_company(auth.uid(), company_id))
  WITH CHECK (public.can_access_company(auth.uid(), company_id));

CREATE POLICY "service_catalog_delete" ON public.service_catalog
  FOR DELETE TO authenticated
  USING (public.can_access_company(auth.uid(), company_id));

CREATE INDEX idx_service_catalog_company ON public.service_catalog(company_id, active);

CREATE TRIGGER update_service_catalog_updated_at
  BEFORE UPDATE ON public.service_catalog
  FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

-- 2) Configurações de NFS-e por empresa
CREATE TABLE public.service_invoice_settings (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  company_id UUID NOT NULL UNIQUE REFERENCES public.companies(id) ON DELETE CASCADE,
  issue_type TEXT NOT NULL DEFAULT 'annfs',
  provider_username TEXT,
  provider_password_encrypted TEXT,
  auth_number TEXT,
  rps_series TEXT,
  rps_next_number INTEGER,
  batch_number INTEGER,
  city_code TEXT,
  city_name TEXT,
  city_state TEXT,
  provider_name TEXT,
  default_tax_location TEXT NOT NULL DEFAULT 'companyMunicipality',
  default_taxation_type TEXT NOT NULL DEFAULT 'taxationInMunicipality',
  default_federal_service_code TEXT,
  default_city_service_code TEXT,
  default_cnae_code TEXT,
  default_iss_rate NUMERIC NOT NULL DEFAULT 0,
  send_email_to_customer BOOLEAN NOT NULL DEFAULT true,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

GRANT SELECT, INSERT, UPDATE, DELETE ON public.service_invoice_settings TO authenticated;
GRANT ALL ON public.service_invoice_settings TO service_role;

ALTER TABLE public.service_invoice_settings ENABLE ROW LEVEL SECURITY;

CREATE POLICY "service_invoice_settings_select" ON public.service_invoice_settings
  FOR SELECT TO authenticated
  USING (public.can_access_company(auth.uid(), company_id));

CREATE POLICY "service_invoice_settings_insert" ON public.service_invoice_settings
  FOR INSERT TO authenticated
  WITH CHECK (public.can_access_company(auth.uid(), company_id));

CREATE POLICY "service_invoice_settings_update" ON public.service_invoice_settings
  FOR UPDATE TO authenticated
  USING (public.can_access_company(auth.uid(), company_id))
  WITH CHECK (public.can_access_company(auth.uid(), company_id));

CREATE TRIGGER update_service_invoice_settings_updated_at
  BEFORE UPDATE ON public.service_invoice_settings
  FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

-- 3) Funções para senha do provedor (criptografada)
CREATE OR REPLACE FUNCTION public.set_service_provider_password(p_company_id UUID, p_password TEXT)
RETURNS VOID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF NOT public.can_access_company(auth.uid(), p_company_id) THEN
    RAISE EXCEPTION 'Acesso negado';
  END IF;

  INSERT INTO public.service_invoice_settings (company_id, provider_password_encrypted)
  VALUES (p_company_id, CASE WHEN p_password IS NULL OR p_password = '' THEN NULL ELSE public.encrypt_sensitive_text(p_password) END)
  ON CONFLICT (company_id) DO UPDATE
    SET provider_password_encrypted = CASE WHEN p_password IS NULL OR p_password = '' THEN NULL ELSE public.encrypt_sensitive_text(p_password) END,
        updated_at = now();
END;
$$;

CREATE OR REPLACE FUNCTION public.get_service_provider_password(p_company_id UUID)
RETURNS TEXT
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_enc TEXT;
BEGIN
  SELECT provider_password_encrypted INTO v_enc
  FROM public.service_invoice_settings WHERE company_id = p_company_id;

  IF v_enc IS NULL THEN RETURN NULL; END IF;
  RETURN public.decrypt_sensitive_text(v_enc);
END;
$$;

REVOKE ALL ON FUNCTION public.get_service_provider_password(UUID) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.get_service_provider_password(UUID) TO service_role;
GRANT EXECUTE ON FUNCTION public.set_service_provider_password(UUID, TEXT) TO authenticated, service_role;

-- 4) Campos complementares de serviço em fiscal_invoices
ALTER TABLE public.fiscal_invoices
  ADD COLUMN IF NOT EXISTS service_code TEXT,
  ADD COLUMN IF NOT EXISTS city_service_code TEXT,
  ADD COLUMN IF NOT EXISTS cnae_code TEXT,
  ADD COLUMN IF NOT EXISTS taxation_type TEXT,
  ADD COLUMN IF NOT EXISTS tax_location TEXT,
  ADD COLUMN IF NOT EXISTS rps_number INTEGER,
  ADD COLUMN IF NOT EXISTS rps_series TEXT,
  ADD COLUMN IF NOT EXISTS iss_base NUMERIC,
  ADD COLUMN IF NOT EXISTS ir_amount NUMERIC,
  ADD COLUMN IF NOT EXISTS csll_amount NUMERIC,
  ADD COLUMN IF NOT EXISTS inss_amount NUMERIC,
  ADD COLUMN IF NOT EXISTS deductions_amount NUMERIC,
  ADD COLUMN IF NOT EXISTS withholdings JSONB,
  ADD COLUMN IF NOT EXISTS service_catalog_id UUID REFERENCES public.service_catalog(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS origin_type TEXT,
  ADD COLUMN IF NOT EXISTS origin_id UUID;

CREATE INDEX IF NOT EXISTS idx_fiscal_invoices_origin ON public.fiscal_invoices(origin_type, origin_id);