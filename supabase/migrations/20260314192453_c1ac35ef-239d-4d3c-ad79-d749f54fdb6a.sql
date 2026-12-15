
-- Table for customer-specific business benefits (discounts, coupons, etc.)
CREATE TABLE public.customer_benefits (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  customer_id UUID NOT NULL REFERENCES public.pdv_customers(id) ON DELETE CASCADE,
  company_id UUID NOT NULL REFERENCES public.companies(id) ON DELETE CASCADE,
  tipo TEXT NOT NULL DEFAULT 'desconto', -- 'desconto', 'cupom', 'frete_gratis', 'brinde', 'personalizado'
  nome TEXT NOT NULL, -- e.g. "Desconto 10% Linha Premium"
  descricao TEXT,
  valor NUMERIC DEFAULT 0, -- discount value (percent or fixed)
  tipo_valor TEXT NOT NULL DEFAULT 'percentual', -- 'percentual' or 'fixo'
  codigo_cupom TEXT, -- coupon code if tipo='cupom'
  ativo BOOLEAN NOT NULL DEFAULT true,
  data_inicio DATE,
  data_fim DATE,
  -- Scope: which products/categories this applies to
  escopo TEXT NOT NULL DEFAULT 'todos', -- 'todos', 'categorias', 'produtos'
  categorias_ids UUID[] DEFAULT '{}', -- product_categories IDs when escopo='categorias'
  produtos_ids UUID[] DEFAULT '{}', -- product IDs when escopo='produtos'
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- Enable RLS
ALTER TABLE public.customer_benefits ENABLE ROW LEVEL SECURITY;

-- RLS: internal users can manage, company members with PDV access can manage
CREATE POLICY "Internal users can manage customer benefits"
  ON public.customer_benefits
  FOR ALL
  TO authenticated
  USING (
    public.is_internal_user(auth.uid())
    OR public.is_company_member(auth.uid(), company_id)
  )
  WITH CHECK (
    public.is_internal_user(auth.uid())
    OR public.is_company_member(auth.uid(), company_id)
  );

-- Updated_at trigger
CREATE TRIGGER update_customer_benefits_updated_at
  BEFORE UPDATE ON public.customer_benefits
  FOR EACH ROW
  EXECUTE FUNCTION public.update_updated_at_column();
