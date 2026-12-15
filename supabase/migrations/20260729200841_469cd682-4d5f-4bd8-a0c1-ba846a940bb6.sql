-- Enum de status de cotação
DO $$ BEGIN
  CREATE TYPE public.quote_status AS ENUM ('rascunho','enviada','em_negociacao','aguardando_resposta','aprovada','convertida','recusada','expirada','cancelada');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

-- Tabela principal de cotações
CREATE TABLE IF NOT EXISTS public.quotes (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id uuid NOT NULL,
  branch_id uuid,
  quote_number text NOT NULL,
  customer_id uuid,
  customer_name text,
  customer_document text,
  customer_email text,
  customer_phone text,
  customer_address text,
  customer_contact text,
  salesperson_id uuid,
  salesperson_name text,
  subtotal numeric NOT NULL DEFAULT 0,
  discount numeric NOT NULL DEFAULT 0,
  freight numeric NOT NULL DEFAULT 0,
  other_expenses numeric NOT NULL DEFAULT 0,
  taxes numeric NOT NULL DEFAULT 0,
  total numeric NOT NULL DEFAULT 0,
  payment_method text,
  payment_terms text,
  delivery_time text,
  delivery_place text,
  warranty text,
  validity_date date,
  notes text,
  extra_info text,
  status public.quote_status NOT NULL DEFAULT 'rascunho',
  converted_sale_id uuid,
  converted_at timestamptz,
  created_by uuid,
  deleted_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (company_id, quote_number)
);

GRANT SELECT, INSERT, UPDATE, DELETE ON public.quotes TO authenticated;
GRANT ALL ON public.quotes TO service_role;
ALTER TABLE public.quotes ENABLE ROW LEVEL SECURITY;

CREATE POLICY "quotes_select" ON public.quotes FOR SELECT TO authenticated
  USING (public.can_access_company(auth.uid(), company_id));
CREATE POLICY "quotes_insert" ON public.quotes FOR INSERT TO authenticated
  WITH CHECK (public.can_access_company(auth.uid(), company_id));
CREATE POLICY "quotes_update" ON public.quotes FOR UPDATE TO authenticated
  USING (public.can_access_company(auth.uid(), company_id));
CREATE POLICY "quotes_delete" ON public.quotes FOR DELETE TO authenticated
  USING (public.can_access_company(auth.uid(), company_id));

CREATE INDEX IF NOT EXISTS idx_quotes_company ON public.quotes(company_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_quotes_status ON public.quotes(status);

-- Itens da cotação (com origem do estoque)
CREATE TABLE IF NOT EXISTS public.quote_items (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  quote_id uuid NOT NULL REFERENCES public.quotes(id) ON DELETE CASCADE,
  product_id uuid,
  product_name text NOT NULL,
  product_code text,
  sku text,
  ncm text,
  unit text,
  description text,
  quantity numeric NOT NULL DEFAULT 1,
  unit_price numeric NOT NULL DEFAULT 0,
  original_price numeric,
  cost numeric,
  discount numeric NOT NULL DEFAULT 0,
  total numeric NOT NULL DEFAULT 0,
  notes text,
  serial_numbers text[],
  source_company_id uuid,
  source_company_name text,
  source_branch_name text,
  source_warehouse_id uuid,
  source_warehouse_name text,
  source_location text,
  source_available_qty numeric,
  position integer NOT NULL DEFAULT 0,
  created_at timestamptz NOT NULL DEFAULT now()
);

GRANT SELECT, INSERT, UPDATE, DELETE ON public.quote_items TO authenticated;
GRANT ALL ON public.quote_items TO service_role;
ALTER TABLE public.quote_items ENABLE ROW LEVEL SECURITY;

CREATE POLICY "quote_items_all" ON public.quote_items FOR ALL TO authenticated
  USING (EXISTS (SELECT 1 FROM public.quotes q WHERE q.id = quote_id AND public.can_access_company(auth.uid(), q.company_id)))
  WITH CHECK (EXISTS (SELECT 1 FROM public.quotes q WHERE q.id = quote_id AND public.can_access_company(auth.uid(), q.company_id)));

CREATE INDEX IF NOT EXISTS idx_quote_items_quote ON public.quote_items(quote_id);

-- Histórico
CREATE TABLE IF NOT EXISTS public.quote_history (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  quote_id uuid NOT NULL REFERENCES public.quotes(id) ON DELETE CASCADE,
  action text NOT NULL,
  field text,
  old_value text,
  new_value text,
  reason text,
  user_id uuid,
  user_name text,
  created_at timestamptz NOT NULL DEFAULT now()
);

GRANT SELECT, INSERT ON public.quote_history TO authenticated;
GRANT ALL ON public.quote_history TO service_role;
ALTER TABLE public.quote_history ENABLE ROW LEVEL SECURITY;

CREATE POLICY "quote_history_select" ON public.quote_history FOR SELECT TO authenticated
  USING (EXISTS (SELECT 1 FROM public.quotes q WHERE q.id = quote_id AND public.can_access_company(auth.uid(), q.company_id)));
CREATE POLICY "quote_history_insert" ON public.quote_history FOR INSERT TO authenticated
  WITH CHECK (EXISTS (SELECT 1 FROM public.quotes q WHERE q.id = quote_id AND public.can_access_company(auth.uid(), q.company_id)));

CREATE INDEX IF NOT EXISTS idx_quote_history_quote ON public.quote_history(quote_id, created_at DESC);

-- Envios
CREATE TABLE IF NOT EXISTS public.quote_sends (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  quote_id uuid NOT NULL REFERENCES public.quotes(id) ON DELETE CASCADE,
  channel text NOT NULL,
  recipient text,
  status text NOT NULL DEFAULT 'enviado',
  error_message text,
  user_id uuid,
  user_name text,
  created_at timestamptz NOT NULL DEFAULT now()
);

GRANT SELECT, INSERT ON public.quote_sends TO authenticated;
GRANT ALL ON public.quote_sends TO service_role;
ALTER TABLE public.quote_sends ENABLE ROW LEVEL SECURITY;

CREATE POLICY "quote_sends_select" ON public.quote_sends FOR SELECT TO authenticated
  USING (EXISTS (SELECT 1 FROM public.quotes q WHERE q.id = quote_id AND public.can_access_company(auth.uid(), q.company_id)));
CREATE POLICY "quote_sends_insert" ON public.quote_sends FOR INSERT TO authenticated
  WITH CHECK (EXISTS (SELECT 1 FROM public.quotes q WHERE q.id = quote_id AND public.can_access_company(auth.uid(), q.company_id)));

-- Configuração do PDF
CREATE TABLE IF NOT EXISTS public.quote_pdf_settings (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id uuid NOT NULL UNIQUE,
  logo_url text,
  primary_color text DEFAULT '#1e3a5f',
  template text NOT NULL DEFAULT 'completo',
  show_stock_origin boolean NOT NULL DEFAULT false,
  show_bank_data boolean NOT NULL DEFAULT true,
  show_signature boolean NOT NULL DEFAULT true,
  bank_data text,
  footer_text text,
  commercial_terms text,
  warranty_text text,
  default_validity_days integer NOT NULL DEFAULT 15,
  default_notes text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

GRANT SELECT, INSERT, UPDATE, DELETE ON public.quote_pdf_settings TO authenticated;
GRANT ALL ON public.quote_pdf_settings TO service_role;
ALTER TABLE public.quote_pdf_settings ENABLE ROW LEVEL SECURITY;

CREATE POLICY "quote_pdf_settings_all" ON public.quote_pdf_settings FOR ALL TO authenticated
  USING (public.can_access_company(auth.uid(), company_id))
  WITH CHECK (public.can_access_company(auth.uid(), company_id));

-- Vínculo venda -> cotação
ALTER TABLE public.sales ADD COLUMN IF NOT EXISTS quote_id uuid;

-- Numeração automática COT-AAAA-000001
CREATE OR REPLACE FUNCTION public.next_quote_number(_company_id uuid)
RETURNS text
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  _year text := to_char(now(), 'YYYY');
  _seq integer;
BEGIN
  SELECT COALESCE(MAX(NULLIF(regexp_replace(quote_number, '^COT-\d{4}-', ''), '')::int), 0) + 1
    INTO _seq
    FROM public.quotes
   WHERE company_id = _company_id
     AND quote_number LIKE 'COT-' || _year || '-%';
  RETURN 'COT-' || _year || '-' || lpad(_seq::text, 6, '0');
END;
$$;

REVOKE EXECUTE ON FUNCTION public.next_quote_number(uuid) FROM anon;
GRANT EXECUTE ON FUNCTION public.next_quote_number(uuid) TO authenticated, service_role;

-- Expiração automática por validade
CREATE OR REPLACE FUNCTION public.expire_quotes()
RETURNS integer
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE _count integer;
BEGIN
  UPDATE public.quotes
     SET status = 'expirada', updated_at = now()
   WHERE deleted_at IS NULL
     AND validity_date IS NOT NULL
     AND validity_date < current_date
     AND status IN ('rascunho','enviada','em_negociacao','aguardando_resposta','aprovada');
  GET DIAGNOSTICS _count = ROW_COUNT;
  RETURN _count;
END;
$$;

REVOKE EXECUTE ON FUNCTION public.expire_quotes() FROM anon;
GRANT EXECUTE ON FUNCTION public.expire_quotes() TO authenticated, service_role;

CREATE TRIGGER trg_quotes_updated_at BEFORE UPDATE ON public.quotes
  FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();
CREATE TRIGGER trg_quote_pdf_settings_updated_at BEFORE UPDATE ON public.quote_pdf_settings
  FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();