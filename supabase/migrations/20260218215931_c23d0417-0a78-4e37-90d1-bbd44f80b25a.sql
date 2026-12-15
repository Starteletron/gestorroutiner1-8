
-- ================================================
-- Kit Templates: define what a kit contains
-- ================================================
CREATE TABLE public.product_kits (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  company_id UUID NOT NULL REFERENCES public.companies(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  description TEXT,
  sku TEXT,
  price NUMERIC NOT NULL DEFAULT 0,
  active BOOLEAN NOT NULL DEFAULT true,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

ALTER TABLE public.product_kits ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Users can view kits of accessible companies"
  ON public.product_kits FOR SELECT
  USING (public.can_access_company(auth.uid(), company_id));

CREATE POLICY "Users can insert kits for accessible companies"
  ON public.product_kits FOR INSERT
  WITH CHECK (public.can_access_company(auth.uid(), company_id));

CREATE POLICY "Users can update kits of accessible companies"
  ON public.product_kits FOR UPDATE
  USING (public.can_access_company(auth.uid(), company_id));

CREATE POLICY "Users can delete kits of accessible companies"
  ON public.product_kits FOR DELETE
  USING (public.can_access_company(auth.uid(), company_id));

CREATE TRIGGER update_product_kits_updated_at
  BEFORE UPDATE ON public.product_kits
  FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

-- ================================================
-- Kit Items: products that compose a kit template
-- ================================================
CREATE TABLE public.product_kit_items (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  kit_id UUID NOT NULL REFERENCES public.product_kits(id) ON DELETE CASCADE,
  product_id UUID NOT NULL REFERENCES public.products(id) ON DELETE CASCADE,
  quantity INTEGER NOT NULL DEFAULT 1,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE(kit_id, product_id)
);

ALTER TABLE public.product_kit_items ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Users can manage kit items via kit access"
  ON public.product_kit_items FOR ALL
  USING (EXISTS (
    SELECT 1 FROM public.product_kits pk 
    WHERE pk.id = kit_id AND public.can_access_company(auth.uid(), pk.company_id)
  ));

-- ================================================
-- Serial Numbers: individual tracked items
-- ================================================
CREATE TABLE public.product_serial_numbers (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  product_id UUID NOT NULL REFERENCES public.products(id) ON DELETE CASCADE,
  company_id UUID NOT NULL REFERENCES public.companies(id) ON DELETE CASCADE,
  serial_number TEXT NOT NULL,
  description TEXT,
  status TEXT NOT NULL DEFAULT 'disponivel', -- disponivel, em_kit, vendido, defeito
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE(company_id, serial_number)
);

ALTER TABLE public.product_serial_numbers ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Users can view serials of accessible companies"
  ON public.product_serial_numbers FOR SELECT
  USING (public.can_access_company(auth.uid(), company_id));

CREATE POLICY "Users can insert serials for accessible companies"
  ON public.product_serial_numbers FOR INSERT
  WITH CHECK (public.can_access_company(auth.uid(), company_id));

CREATE POLICY "Users can update serials of accessible companies"
  ON public.product_serial_numbers FOR UPDATE
  USING (public.can_access_company(auth.uid(), company_id));

CREATE POLICY "Users can delete serials of accessible companies"
  ON public.product_serial_numbers FOR DELETE
  USING (public.can_access_company(auth.uid(), company_id));

CREATE TRIGGER update_product_serial_numbers_updated_at
  BEFORE UPDATE ON public.product_serial_numbers
  FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

-- ================================================
-- Kit Instances: assembled kits with serial numbers
-- ================================================
CREATE TABLE public.kit_instances (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  kit_id UUID NOT NULL REFERENCES public.product_kits(id) ON DELETE CASCADE,
  company_id UUID NOT NULL REFERENCES public.companies(id) ON DELETE CASCADE,
  name TEXT, -- optional custom name for this specific assembled kit
  status TEXT NOT NULL DEFAULT 'montado', -- montado, desmontado, vendido
  assembled_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  assembled_by UUID,
  disassembled_at TIMESTAMPTZ,
  notes TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

ALTER TABLE public.kit_instances ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Users can view kit instances of accessible companies"
  ON public.kit_instances FOR SELECT
  USING (public.can_access_company(auth.uid(), company_id));

CREATE POLICY "Users can insert kit instances for accessible companies"
  ON public.kit_instances FOR INSERT
  WITH CHECK (public.can_access_company(auth.uid(), company_id));

CREATE POLICY "Users can update kit instances of accessible companies"
  ON public.kit_instances FOR UPDATE
  USING (public.can_access_company(auth.uid(), company_id));

CREATE POLICY "Users can delete kit instances of accessible companies"
  ON public.kit_instances FOR DELETE
  USING (public.can_access_company(auth.uid(), company_id));

CREATE TRIGGER update_kit_instances_updated_at
  BEFORE UPDATE ON public.kit_instances
  FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

-- ================================================
-- Kit Instance Serials: which serial numbers are in which assembled kit
-- ================================================
CREATE TABLE public.kit_instance_serials (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  kit_instance_id UUID NOT NULL REFERENCES public.kit_instances(id) ON DELETE CASCADE,
  serial_number_id UUID NOT NULL REFERENCES public.product_serial_numbers(id) ON DELETE CASCADE,
  product_id UUID NOT NULL REFERENCES public.products(id) ON DELETE CASCADE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE(kit_instance_id, serial_number_id)
);

ALTER TABLE public.kit_instance_serials ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Users can manage kit instance serials via kit instance access"
  ON public.kit_instance_serials FOR ALL
  USING (EXISTS (
    SELECT 1 FROM public.kit_instances ki 
    WHERE ki.id = kit_instance_id AND public.can_access_company(auth.uid(), ki.company_id)
  ));

-- ================================================
-- Index for fast serial number search
-- ================================================
CREATE INDEX idx_serial_numbers_serial ON public.product_serial_numbers(serial_number);
CREATE INDEX idx_serial_numbers_product ON public.product_serial_numbers(product_id);
CREATE INDEX idx_serial_numbers_status ON public.product_serial_numbers(status);
CREATE INDEX idx_kit_instances_kit ON public.kit_instances(kit_id);
CREATE INDEX idx_kit_instances_status ON public.kit_instances(status);
CREATE INDEX idx_kit_instance_serials_serial ON public.kit_instance_serials(serial_number_id);
