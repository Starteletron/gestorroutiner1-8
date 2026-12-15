ALTER TABLE public.sales
  ADD COLUMN IF NOT EXISTS nota_fiscal_url text,
  ADD COLUMN IF NOT EXISTS nota_fiscal_xml_url text,
  ADD COLUMN IF NOT EXISTS nota_fiscal_numero text,
  ADD COLUMN IF NOT EXISTS nota_fiscal_chave text,
  ADD COLUMN IF NOT EXISTS nota_fiscal_emitida_em date,
  ADD COLUMN IF NOT EXISTS nota_fiscal_anexada_em timestamptz,
  ADD COLUMN IF NOT EXISTS nota_fiscal_anexada_por uuid,
  ADD COLUMN IF NOT EXISTS nota_fiscal_observacao text;

CREATE INDEX IF NOT EXISTS idx_sales_nota_fiscal_pendente
  ON public.sales (company_id, created_at DESC)
  WHERE nota_fiscal_url IS NULL AND spedy_invoice_id IS NULL;