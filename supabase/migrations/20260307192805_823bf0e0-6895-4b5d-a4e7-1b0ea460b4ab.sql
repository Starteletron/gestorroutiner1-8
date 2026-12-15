
-- Models table (e.g., "Motor T25", "Motor T40", "Gerador 5kW")
CREATE TABLE public.product_models (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id UUID NOT NULL REFERENCES public.companies(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  description TEXT,
  category TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE(company_id, name)
);

-- Junction table: which products are compatible with which models
CREATE TABLE public.product_model_compatibility (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  product_id UUID NOT NULL REFERENCES public.products(id) ON DELETE CASCADE,
  model_id UUID NOT NULL REFERENCES public.product_models(id) ON DELETE CASCADE,
  notes TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE(product_id, model_id)
);

-- RLS
ALTER TABLE public.product_models ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.product_model_compatibility ENABLE ROW LEVEL SECURITY;

-- Policies for product_models
CREATE POLICY "Users can view models of accessible companies"
  ON public.product_models FOR SELECT
  TO authenticated
  USING (public.can_access_company(auth.uid(), company_id));

CREATE POLICY "Users can manage models of accessible companies"
  ON public.product_models FOR ALL
  TO authenticated
  USING (public.can_access_company(auth.uid(), company_id))
  WITH CHECK (public.can_access_company(auth.uid(), company_id));

-- Policies for product_model_compatibility
CREATE POLICY "Users can view compatibility of accessible products"
  ON public.product_model_compatibility FOR SELECT
  TO authenticated
  USING (EXISTS (
    SELECT 1 FROM public.products p
    WHERE p.id = product_id
    AND public.can_access_company(auth.uid(), p.company_id)
  ));

CREATE POLICY "Users can manage compatibility of accessible products"
  ON public.product_model_compatibility FOR ALL
  TO authenticated
  USING (EXISTS (
    SELECT 1 FROM public.products p
    WHERE p.id = product_id
    AND public.can_access_company(auth.uid(), p.company_id)
  ))
  WITH CHECK (EXISTS (
    SELECT 1 FROM public.products p
    WHERE p.id = product_id
    AND public.can_access_company(auth.uid(), p.company_id)
  ));

-- Trigger for updated_at
CREATE TRIGGER update_product_models_updated_at
  BEFORE UPDATE ON public.product_models
  FOR EACH ROW
  EXECUTE FUNCTION public.update_updated_at_column();
