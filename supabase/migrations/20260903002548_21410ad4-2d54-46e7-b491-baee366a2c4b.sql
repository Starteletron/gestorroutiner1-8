CREATE TABLE public.lavajato_settings (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id uuid NOT NULL REFERENCES public.companies(id) ON DELETE CASCADE,
  slug text NOT NULL,
  ativo boolean NOT NULL DEFAULT true,
  app_nome text,
  cor_tema text NOT NULL DEFAULT '#0ea5e9',
  logo_url text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE UNIQUE INDEX lavajato_settings_company_idx ON public.lavajato_settings (company_id);
CREATE UNIQUE INDEX lavajato_settings_slug_idx ON public.lavajato_settings (lower(slug));

GRANT SELECT, INSERT, UPDATE, DELETE ON public.lavajato_settings TO authenticated;
GRANT ALL ON public.lavajato_settings TO service_role;

ALTER TABLE public.lavajato_settings ENABLE ROW LEVEL SECURITY;

CREATE POLICY "lavajato_settings_access" ON public.lavajato_settings FOR ALL TO authenticated
USING (public.can_access_company(auth.uid(), company_id))
WITH CHECK (public.can_access_company(auth.uid(), company_id));

CREATE TRIGGER update_lavajato_settings_updated_at
BEFORE UPDATE ON public.lavajato_settings
FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

CREATE OR REPLACE FUNCTION public.get_lavajato_app_by_slug(_slug text)
RETURNS TABLE (company_id uuid, app_nome text, cor_tema text, logo_url text)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT s.company_id, COALESCE(s.app_nome, c.nome_fantasia, c.razao_social), s.cor_tema, s.logo_url
  FROM public.lavajato_settings s
  JOIN public.companies c ON c.id = s.company_id
  WHERE lower(s.slug) = lower(_slug) AND s.ativo = true
  LIMIT 1
$$;

GRANT EXECUTE ON FUNCTION public.get_lavajato_app_by_slug(text) TO anon, authenticated;