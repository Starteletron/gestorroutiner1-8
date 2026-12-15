
-- Table to store multiple images per product
CREATE TABLE public.product_images (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  product_id UUID NOT NULL REFERENCES public.products(id) ON DELETE CASCADE,
  company_id UUID NOT NULL REFERENCES public.companies(id) ON DELETE CASCADE,
  image_url TEXT NOT NULL,
  sort_order INTEGER NOT NULL DEFAULT 0,
  created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now()
);

-- Index for fast lookup
CREATE INDEX idx_product_images_product_id ON public.product_images(product_id);

-- RLS
ALTER TABLE public.product_images ENABLE ROW LEVEL SECURITY;

-- Internal users can manage images for companies in their tenant
CREATE POLICY "Internal users can manage product images"
  ON public.product_images FOR ALL
  USING (
    public.is_internal_user(auth.uid())
    OR EXISTS (
      SELECT 1 FROM public.company_members
      WHERE company_members.user_id = auth.uid()
        AND company_members.company_id = product_images.company_id
        AND company_members.status = 'ativo'
    )
  );

-- Public read access for storefront
CREATE POLICY "Public can view product images"
  ON public.product_images FOR SELECT
  USING (true);
