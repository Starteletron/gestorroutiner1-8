-- Create fiscal_invoices table
CREATE TABLE public.fiscal_invoices (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id UUID REFERENCES public.companies(id) ON DELETE CASCADE,
  customer_id UUID,
  financial_record_id UUID REFERENCES public.company_financial_transactions(id) ON DELETE SET NULL,
  spedy_invoice_id TEXT,
  integration_id TEXT UNIQUE,
  invoice_type TEXT DEFAULT 'NFS-e',
  status TEXT DEFAULT 'created',
  amount NUMERIC(12,2),
  net_amount NUMERIC(12,2),
  iss_rate NUMERIC(10,4),
  iss_amount NUMERIC(12,2),
  iss_withheld BOOLEAN DEFAULT false,
  description TEXT,
  receiver_name TEXT,
  receiver_document TEXT,
  receiver_email TEXT,
  invoice_number TEXT,
  pdf_url TEXT,
  xml_url TEXT,
  processing_status TEXT,
  processing_message TEXT,
  processing_code TEXT,
  issued_on TIMESTAMP WITH TIME ZONE,
  authorized_at TIMESTAMP WITH TIME ZONE,
  canceled_at TIMESTAMP WITH TIME ZONE,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT now(),
  updated_at TIMESTAMP WITH TIME ZONE DEFAULT now()
);

-- Create fiscal_invoice_events table
CREATE TABLE public.fiscal_invoice_events (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  fiscal_invoice_id UUID REFERENCES public.fiscal_invoices(id) ON DELETE CASCADE,
  spedy_event_id TEXT,
  event_type TEXT,
  payload JSONB,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT now()
);

-- Create fiscal_settings table for Spedy config
CREATE TABLE public.fiscal_settings (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id UUID REFERENCES public.tenants(id) ON DELETE CASCADE,
  environment TEXT DEFAULT 'sandbox',
  spedy_api_key TEXT,
  webhook_url TEXT,
  default_federal_service_code TEXT,
  default_city_service_code TEXT,
  default_taxation_type TEXT,
  default_iss_rate NUMERIC(10,4),
  auto_send_email BOOLEAN DEFAULT true,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT now(),
  updated_at TIMESTAMP WITH TIME ZONE DEFAULT now(),
  UNIQUE(tenant_id)
);

-- Enable RLS
ALTER TABLE public.fiscal_invoices ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.fiscal_invoice_events ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.fiscal_settings ENABLE ROW LEVEL SECURITY;

-- Policies for fiscal_invoices
CREATE POLICY "Users with financial access can view fiscal invoices" 
ON public.fiscal_invoices FOR SELECT 
USING (
  can_access_company_financials(auth.uid(), company_id) OR is_admin(auth.uid()) OR is_internal_user(auth.uid())
);

CREATE POLICY "Users with financial access can insert fiscal invoices" 
ON public.fiscal_invoices FOR INSERT 
WITH CHECK (
  can_access_company_financials(auth.uid(), company_id) OR is_admin(auth.uid()) OR is_internal_user(auth.uid())
);

CREATE POLICY "Users with financial access can update fiscal invoices" 
ON public.fiscal_invoices FOR UPDATE 
USING (
  can_access_company_financials(auth.uid(), company_id) OR is_admin(auth.uid()) OR is_internal_user(auth.uid())
);

-- Policies for fiscal_invoice_events
CREATE POLICY "Users with financial access can view fiscal invoice events" 
ON public.fiscal_invoice_events FOR SELECT 
USING (
  EXISTS (
    SELECT 1 FROM public.fiscal_invoices fi
    WHERE fi.id = fiscal_invoice_events.fiscal_invoice_id 
    AND (can_access_company_financials(auth.uid(), fi.company_id) OR is_admin(auth.uid()) OR is_internal_user(auth.uid()))
  )
);

-- Policies for fiscal_settings
CREATE POLICY "Admins can view fiscal settings" 
ON public.fiscal_settings FOR SELECT 
USING (
  tenant_id = get_user_tenant_id(auth.uid()) AND (is_admin(auth.uid()) OR is_internal_user(auth.uid()))
);

CREATE POLICY "Admins can manage fiscal settings" 
ON public.fiscal_settings FOR ALL 
USING (
  tenant_id = get_user_tenant_id(auth.uid()) AND (is_admin(auth.uid()) OR is_internal_user(auth.uid()))
);

-- Add updated_at triggers (function already exists from previous attempt or standard schema)
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_trigger WHERE tgname = 'update_fiscal_invoices_updated_at') THEN
    CREATE TRIGGER update_fiscal_invoices_updated_at
    BEFORE UPDATE ON public.fiscal_invoices
    FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();
  END IF;
  
  IF NOT EXISTS (SELECT 1 FROM pg_trigger WHERE tgname = 'update_fiscal_settings_updated_at') THEN
    CREATE TRIGGER update_fiscal_settings_updated_at
    BEFORE UPDATE ON public.fiscal_settings
    FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();
  END IF;
END $$;
