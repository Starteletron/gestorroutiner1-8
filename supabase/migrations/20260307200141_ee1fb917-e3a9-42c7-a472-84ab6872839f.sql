
-- Table to store predefined stock location options per company
CREATE TABLE public.stock_location_options (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  company_id UUID NOT NULL REFERENCES public.companies(id) ON DELETE CASCADE,
  tipo TEXT NOT NULL, -- 'zona', 'corredor', 'prateleira', 'nivel', 'bloco'
  valor TEXT NOT NULL,
  created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now()
);

-- Unique constraint: no duplicate value per type per company
ALTER TABLE public.stock_location_options ADD CONSTRAINT stock_location_options_unique UNIQUE (company_id, tipo, valor);

-- Enable RLS
ALTER TABLE public.stock_location_options ENABLE ROW LEVEL SECURITY;

-- RLS: Users who can access the company can read
CREATE POLICY "Users can read stock location options of their company"
  ON public.stock_location_options FOR SELECT
  TO authenticated
  USING (public.can_access_company(auth.uid(), company_id));

-- RLS: Users who can access the company can insert
CREATE POLICY "Users can insert stock location options"
  ON public.stock_location_options FOR INSERT
  TO authenticated
  WITH CHECK (public.can_access_company(auth.uid(), company_id));

-- RLS: Users who can access the company can delete
CREATE POLICY "Users can delete stock location options"
  ON public.stock_location_options FOR DELETE
  TO authenticated
  USING (public.can_access_company(auth.uid(), company_id));
