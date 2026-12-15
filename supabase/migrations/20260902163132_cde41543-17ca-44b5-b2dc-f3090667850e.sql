CREATE TABLE public.help_editors (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL UNIQUE,
  granted_by uuid,
  created_at timestamptz NOT NULL DEFAULT now()
);

GRANT SELECT ON public.help_editors TO authenticated;
GRANT INSERT, UPDATE, DELETE ON public.help_editors TO authenticated;
GRANT ALL ON public.help_editors TO service_role;

ALTER TABLE public.help_editors ENABLE ROW LEVEL SECURITY;

CREATE OR REPLACE FUNCTION public.can_edit_help(_user_id uuid DEFAULT auth.uid())
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT _user_id IS NOT NULL AND (
    public.has_role(_user_id, 'socio_admin'::app_role)
    OR public.has_role(_user_id, 'super_admin'::app_role)
    OR EXISTS (SELECT 1 FROM public.help_editors he WHERE he.user_id = _user_id)
  )
$$;

CREATE OR REPLACE FUNCTION public.is_help_admin(_user_id uuid DEFAULT auth.uid())
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT _user_id IS NOT NULL AND (
    public.has_role(_user_id, 'socio_admin'::app_role)
    OR public.has_role(_user_id, 'super_admin'::app_role)
  )
$$;

CREATE POLICY "Editores e admins veem a lista de editores"
ON public.help_editors FOR SELECT TO authenticated
USING (public.can_edit_help(auth.uid()));

CREATE POLICY "Admins gerenciam editores"
ON public.help_editors FOR ALL TO authenticated
USING (public.is_help_admin(auth.uid()))
WITH CHECK (public.is_help_admin(auth.uid()));

CREATE TABLE public.help_articles (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  slug text NOT NULL UNIQUE,
  title text NOT NULL,
  summary text NOT NULL DEFAULT '',
  category text NOT NULL DEFAULT 'dp',
  keywords text[] NOT NULL DEFAULT '{}',
  reading_minutes integer NOT NULL DEFAULT 3,
  status text NOT NULL DEFAULT 'rascunho',
  visibility text NOT NULL DEFAULT 'ambos',
  created_by uuid,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE public.help_article_steps (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  article_id uuid NOT NULL REFERENCES public.help_articles(id) ON DELETE CASCADE,
  position integer NOT NULL DEFAULT 0,
  title text NOT NULL DEFAULT '',
  body text NOT NULL DEFAULT '',
  bullets text[] NOT NULL DEFAULT '{}',
  tip text,
  warning text,
  image_url text,
  image_alt text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX idx_help_article_steps_article ON public.help_article_steps(article_id, position);

GRANT SELECT, INSERT, UPDATE, DELETE ON public.help_articles TO authenticated;
GRANT ALL ON public.help_articles TO service_role;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.help_article_steps TO authenticated;
GRANT ALL ON public.help_article_steps TO service_role;

ALTER TABLE public.help_articles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.help_article_steps ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Usuarios veem tutoriais publicados"
ON public.help_articles FOR SELECT TO authenticated
USING (status = 'publicado' OR public.can_edit_help(auth.uid()));

CREATE POLICY "Editores criam tutoriais"
ON public.help_articles FOR INSERT TO authenticated
WITH CHECK (public.can_edit_help(auth.uid()));

CREATE POLICY "Editores atualizam tutoriais"
ON public.help_articles FOR UPDATE TO authenticated
USING (public.can_edit_help(auth.uid()))
WITH CHECK (public.can_edit_help(auth.uid()));

CREATE POLICY "Editores removem tutoriais"
ON public.help_articles FOR DELETE TO authenticated
USING (public.can_edit_help(auth.uid()));

CREATE POLICY "Usuarios veem passos de tutoriais publicados"
ON public.help_article_steps FOR SELECT TO authenticated
USING (EXISTS (
  SELECT 1 FROM public.help_articles a
  WHERE a.id = article_id AND (a.status = 'publicado' OR public.can_edit_help(auth.uid()))
));

CREATE POLICY "Editores gerenciam passos"
ON public.help_article_steps FOR ALL TO authenticated
USING (public.can_edit_help(auth.uid()))
WITH CHECK (public.can_edit_help(auth.uid()));

CREATE TRIGGER update_help_articles_updated_at
BEFORE UPDATE ON public.help_articles
FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

CREATE TRIGGER update_help_article_steps_updated_at
BEFORE UPDATE ON public.help_article_steps
FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

CREATE POLICY "Leitura publica das imagens de ajuda"
ON storage.objects FOR SELECT
USING (bucket_id = 'help-tutorials');

CREATE POLICY "Editores enviam imagens de ajuda"
ON storage.objects FOR INSERT TO authenticated
WITH CHECK (bucket_id = 'help-tutorials' AND public.can_edit_help(auth.uid()));

CREATE POLICY "Editores atualizam imagens de ajuda"
ON storage.objects FOR UPDATE TO authenticated
USING (bucket_id = 'help-tutorials' AND public.can_edit_help(auth.uid()));

CREATE POLICY "Editores removem imagens de ajuda"
ON storage.objects FOR DELETE TO authenticated
USING (bucket_id = 'help-tutorials' AND public.can_edit_help(auth.uid()));