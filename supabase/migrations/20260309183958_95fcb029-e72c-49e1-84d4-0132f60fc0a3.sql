
-- Add transportadora to purchases
ALTER TABLE public.purchases ADD COLUMN IF NOT EXISTS transportadora text;

-- Create purchase_receiving table for per-item receiving records
CREATE TABLE public.purchase_receiving (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  purchase_id uuid NOT NULL REFERENCES public.purchases(id) ON DELETE CASCADE,
  purchase_item_id uuid REFERENCES public.purchase_items(id) ON DELETE CASCADE,
  product_id uuid REFERENCES public.products(id),
  company_id uuid NOT NULL REFERENCES public.companies(id) ON DELETE CASCADE,
  quantidade_recebida numeric NOT NULL DEFAULT 0,
  fornecedor text,
  transportadora text,
  data_recebimento timestamptz NOT NULL DEFAULT now(),
  condicao text NOT NULL DEFAULT 'sem_avaria',
  avaria_descricao text,
  avaria_fotos text[] DEFAULT '{}',
  recebido_por uuid,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

-- Enable RLS
ALTER TABLE public.purchase_receiving ENABLE ROW LEVEL SECURITY;

-- RLS policies
CREATE POLICY "Users can view receiving records for their companies"
  ON public.purchase_receiving FOR SELECT TO authenticated
  USING (public.can_access_company(auth.uid(), company_id));

CREATE POLICY "Users can insert receiving records for their companies"
  ON public.purchase_receiving FOR INSERT TO authenticated
  WITH CHECK (public.can_access_company(auth.uid(), company_id));

CREATE POLICY "Users can update receiving records for their companies"
  ON public.purchase_receiving FOR UPDATE TO authenticated
  USING (public.can_access_company(auth.uid(), company_id));

CREATE POLICY "Users can delete receiving records for their companies"
  ON public.purchase_receiving FOR DELETE TO authenticated
  USING (public.can_access_company(auth.uid(), company_id));
