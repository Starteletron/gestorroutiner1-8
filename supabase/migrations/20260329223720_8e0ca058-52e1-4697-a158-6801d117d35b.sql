
-- Create product_colors table
CREATE TABLE public.product_colors (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id UUID NOT NULL REFERENCES public.companies(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  hex_code TEXT NOT NULL DEFAULT '#000000',
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE(company_id, name)
);

-- Add color_id to products
ALTER TABLE public.products ADD COLUMN color_id UUID REFERENCES public.product_colors(id) ON DELETE SET NULL;

-- Enable RLS
ALTER TABLE public.product_colors ENABLE ROW LEVEL SECURITY;

-- RLS: Internal users can read colors for companies they access
CREATE POLICY "Internal users can manage product colors"
ON public.product_colors
FOR ALL
TO authenticated
USING (
  public.is_internal_user(auth.uid()) 
  AND public.can_access_company(auth.uid(), company_id)
)
WITH CHECK (
  public.is_internal_user(auth.uid()) 
  AND public.can_access_company(auth.uid(), company_id)
);

-- RLS: Company members can read and manage colors
CREATE POLICY "Company members can manage product colors"
ON public.product_colors
FOR ALL
TO authenticated
USING (
  public.is_company_member(auth.uid(), company_id)
)
WITH CHECK (
  public.is_company_member(auth.uid(), company_id)
);

-- RLS: Public read for store (anonymous users need to see color info)
CREATE POLICY "Public can read product colors"
ON public.product_colors
FOR SELECT
TO anon, authenticated
USING (true);

-- Updated at trigger
CREATE TRIGGER update_product_colors_updated_at
  BEFORE UPDATE ON public.product_colors
  FOR EACH ROW
  EXECUTE FUNCTION public.update_updated_at_column();
