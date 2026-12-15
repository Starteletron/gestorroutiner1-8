
-- Table for damaged products
CREATE TABLE public.product_damages (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id UUID NOT NULL REFERENCES public.companies(id) ON DELETE CASCADE,
  product_id UUID REFERENCES public.products(id) ON DELETE SET NULL,
  motivo TEXT NOT NULL,
  descricao TEXT,
  status TEXT NOT NULL DEFAULT 'pendente',
  responsaveis TEXT[] DEFAULT '{}',
  fotos TEXT[] DEFAULT '{}',
  quantidade INTEGER NOT NULL DEFAULT 1,
  created_by UUID REFERENCES auth.users(id),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

ALTER TABLE public.product_damages ENABLE ROW LEVEL SECURITY;

-- RLS: company members can read
CREATE POLICY "Company members can read damages"
  ON public.product_damages FOR SELECT TO authenticated
  USING (public.is_company_member(auth.uid(), company_id));

-- RLS: company members can insert
CREATE POLICY "Company members can insert damages"
  ON public.product_damages FOR INSERT TO authenticated
  WITH CHECK (public.is_company_member(auth.uid(), company_id));

-- RLS: company members can update
CREATE POLICY "Company members can update damages"
  ON public.product_damages FOR UPDATE TO authenticated
  USING (public.is_company_member(auth.uid(), company_id));

-- RLS: company members can delete
CREATE POLICY "Company members can delete damages"
  ON public.product_damages FOR DELETE TO authenticated
  USING (public.is_company_member(auth.uid(), company_id));

-- Internal users with company access can also manage
CREATE POLICY "Internal users can read damages"
  ON public.product_damages FOR SELECT TO authenticated
  USING (public.is_internal_user(auth.uid()) AND public.can_access_company(auth.uid(), company_id));

CREATE POLICY "Internal users can manage damages"
  ON public.product_damages FOR ALL TO authenticated
  USING (public.is_internal_user(auth.uid()) AND public.can_access_company(auth.uid(), company_id));

-- Storage bucket for damage photos
INSERT INTO storage.buckets (id, name, public) VALUES ('damage-photos', 'damage-photos', true);

-- Storage policies
CREATE POLICY "Authenticated users can upload damage photos"
  ON storage.objects FOR INSERT TO authenticated
  WITH CHECK (bucket_id = 'damage-photos');

CREATE POLICY "Anyone can view damage photos"
  ON storage.objects FOR SELECT TO public
  USING (bucket_id = 'damage-photos');

CREATE POLICY "Authenticated users can delete damage photos"
  ON storage.objects FOR DELETE TO authenticated
  USING (bucket_id = 'damage-photos');
