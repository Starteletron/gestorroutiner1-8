
CREATE TABLE public.company_store_config (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id uuid NOT NULL REFERENCES public.companies(id) ON DELETE CASCADE,
  slug text NOT NULL,
  ativo boolean NOT NULL DEFAULT false,
  nome_loja text NOT NULL DEFAULT '',
  descricao text DEFAULT '',
  logo_url text,
  banner_url text,
  cor_primaria text DEFAULT '#0ea5e9',
  cor_secundaria text DEFAULT '#0f172a',
  whatsapp text,
  telefone text,
  instagram text,
  facebook text,
  horario_funcionamento text,
  categorias_visiveis text[] DEFAULT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT company_store_config_slug_unique UNIQUE (slug),
  CONSTRAINT company_store_config_company_unique UNIQUE (company_id)
);

ALTER TABLE public.company_store_config ENABLE ROW LEVEL SECURITY;

-- Public read for active stores (anyone can view the storefront)
CREATE POLICY "Public can view active stores"
  ON public.company_store_config FOR SELECT
  USING (ativo = true);

-- Company members can view their own store config
CREATE POLICY "Members can view own store config"
  ON public.company_store_config FOR SELECT
  TO authenticated
  USING (public.can_access_company(auth.uid(), company_id));

-- Admin/internal can manage store config
CREATE POLICY "Members can insert own store config"
  ON public.company_store_config FOR INSERT
  TO authenticated
  WITH CHECK (public.can_access_company(auth.uid(), company_id));

CREATE POLICY "Members can update own store config"
  ON public.company_store_config FOR UPDATE
  TO authenticated
  USING (public.can_access_company(auth.uid(), company_id));

-- Products need public read access for active stores
CREATE POLICY "Public can view products of active stores"
  ON public.products FOR SELECT
  USING (
    EXISTS (
      SELECT 1 FROM public.company_store_config
      WHERE company_id = products.company_id
      AND ativo = true
    )
  );
