
CREATE TABLE IF NOT EXISTS public.site_submodule_configs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id uuid NOT NULL REFERENCES public.companies(id) ON DELETE CASCADE,
  submodule_key text NOT NULL,
  ativo boolean NOT NULL DEFAULT false,
  slug text,
  identidade jsonb NOT NULL DEFAULT '{}'::jsonb,
  seo jsonb NOT NULL DEFAULT '{}'::jsonb,
  contato jsonb NOT NULL DEFAULT '{}'::jsonb,
  config jsonb NOT NULL DEFAULT '{}'::jsonb,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (company_id, submodule_key)
);

CREATE INDEX IF NOT EXISTS idx_site_submodule_configs_company ON public.site_submodule_configs(company_id);
CREATE INDEX IF NOT EXISTS idx_site_submodule_configs_slug ON public.site_submodule_configs(submodule_key, slug) WHERE ativo = true;

GRANT SELECT ON public.site_submodule_configs TO anon;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.site_submodule_configs TO authenticated;
GRANT ALL ON public.site_submodule_configs TO service_role;

ALTER TABLE public.site_submodule_configs ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Public can read active submodule configs"
  ON public.site_submodule_configs FOR SELECT
  TO anon, authenticated
  USING (ativo = true);

CREATE POLICY "Company members can read their configs"
  ON public.site_submodule_configs FOR SELECT
  TO authenticated
  USING (public.is_member_of_company_or_parent(auth.uid(), company_id));

CREATE POLICY "Company members can insert configs"
  ON public.site_submodule_configs FOR INSERT
  TO authenticated
  WITH CHECK (public.is_member_of_company_or_parent(auth.uid(), company_id));

CREATE POLICY "Company members can update configs"
  ON public.site_submodule_configs FOR UPDATE
  TO authenticated
  USING (public.is_member_of_company_or_parent(auth.uid(), company_id))
  WITH CHECK (public.is_member_of_company_or_parent(auth.uid(), company_id));

CREATE POLICY "Company members can delete configs"
  ON public.site_submodule_configs FOR DELETE
  TO authenticated
  USING (public.is_member_of_company_or_parent(auth.uid(), company_id));

CREATE TRIGGER trg_site_submodule_configs_updated_at
  BEFORE UPDATE ON public.site_submodule_configs
  FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();
