
CREATE TABLE IF NOT EXISTS public.product_internal_uses (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id uuid NOT NULL,
  product_id uuid,
  serial_number_id uuid,
  motivo text NOT NULL,
  descricao text,
  observacoes text,
  status text NOT NULL DEFAULT 'em_uso',
  quantidade integer NOT NULL DEFAULT 1,
  fotos text[] DEFAULT ARRAY[]::text[],
  documentos jsonb NOT NULL DEFAULT '[]'::jsonb,
  responsaveis uuid[] DEFAULT ARRAY[]::uuid[],
  created_by uuid,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

GRANT SELECT, INSERT, UPDATE, DELETE ON public.product_internal_uses TO authenticated;
GRANT ALL ON public.product_internal_uses TO service_role;

ALTER TABLE public.product_internal_uses ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Company members read internal uses" ON public.product_internal_uses
  FOR SELECT USING (is_company_member(auth.uid(), company_id));
CREATE POLICY "Company members insert internal uses" ON public.product_internal_uses
  FOR INSERT WITH CHECK (is_company_member(auth.uid(), company_id));
CREATE POLICY "Company members update internal uses" ON public.product_internal_uses
  FOR UPDATE USING (is_company_member(auth.uid(), company_id));
CREATE POLICY "Company members delete internal uses" ON public.product_internal_uses
  FOR DELETE USING (is_company_member(auth.uid(), company_id));
CREATE POLICY "Internal users manage internal uses" ON public.product_internal_uses
  FOR ALL USING (is_internal_user(auth.uid()) AND can_access_company(auth.uid(), company_id));

CREATE INDEX IF NOT EXISTS idx_product_internal_uses_company ON public.product_internal_uses(company_id);
CREATE INDEX IF NOT EXISTS idx_product_internal_uses_serial ON public.product_internal_uses(serial_number_id);
CREATE INDEX IF NOT EXISTS idx_product_internal_uses_product ON public.product_internal_uses(product_id);

CREATE TRIGGER update_product_internal_uses_updated_at
  BEFORE UPDATE ON public.product_internal_uses
  FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();
