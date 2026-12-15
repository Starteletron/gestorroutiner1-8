
ALTER TABLE public.product_damages
  ADD COLUMN IF NOT EXISTS documentos jsonb NOT NULL DEFAULT '[]'::jsonb,
  ADD COLUMN IF NOT EXISTS observacoes text;

CREATE TABLE IF NOT EXISTS public.product_damage_comments (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  damage_id uuid NOT NULL REFERENCES public.product_damages(id) ON DELETE CASCADE,
  company_id uuid NOT NULL,
  user_id uuid,
  user_name text,
  comment text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);

GRANT SELECT, INSERT, UPDATE, DELETE ON public.product_damage_comments TO authenticated;
GRANT ALL ON public.product_damage_comments TO service_role;

ALTER TABLE public.product_damage_comments ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Members can read damage comments"
  ON public.product_damage_comments FOR SELECT TO authenticated
  USING (
    public.is_company_member(auth.uid(), company_id)
    OR (public.is_internal_user(auth.uid()) AND public.can_access_company(auth.uid(), company_id))
  );

CREATE POLICY "Members can insert damage comments"
  ON public.product_damage_comments FOR INSERT TO authenticated
  WITH CHECK (
    public.is_company_member(auth.uid(), company_id)
    OR (public.is_internal_user(auth.uid()) AND public.can_access_company(auth.uid(), company_id))
  );

CREATE POLICY "Authors can update their damage comments"
  ON public.product_damage_comments FOR UPDATE TO authenticated
  USING (user_id = auth.uid() OR public.is_admin(auth.uid()));

CREATE POLICY "Authors can delete their damage comments"
  ON public.product_damage_comments FOR DELETE TO authenticated
  USING (user_id = auth.uid() OR public.is_admin(auth.uid()));

CREATE INDEX IF NOT EXISTS idx_damage_comments_damage ON public.product_damage_comments(damage_id, created_at DESC);

CREATE TABLE IF NOT EXISTS public.product_damage_history (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  damage_id uuid NOT NULL REFERENCES public.product_damages(id) ON DELETE CASCADE,
  company_id uuid NOT NULL,
  user_id uuid,
  action text NOT NULL,
  field text,
  old_value text,
  new_value text,
  created_at timestamptz NOT NULL DEFAULT now()
);

GRANT SELECT, INSERT ON public.product_damage_history TO authenticated;
GRANT ALL ON public.product_damage_history TO service_role;

ALTER TABLE public.product_damage_history ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Members can read damage history"
  ON public.product_damage_history FOR SELECT TO authenticated
  USING (
    public.is_company_member(auth.uid(), company_id)
    OR (public.is_internal_user(auth.uid()) AND public.can_access_company(auth.uid(), company_id))
  );

CREATE POLICY "Members can insert damage history"
  ON public.product_damage_history FOR INSERT TO authenticated
  WITH CHECK (
    public.is_company_member(auth.uid(), company_id)
    OR (public.is_internal_user(auth.uid()) AND public.can_access_company(auth.uid(), company_id))
  );

CREATE INDEX IF NOT EXISTS idx_damage_history_damage ON public.product_damage_history(damage_id, created_at DESC);

CREATE OR REPLACE FUNCTION public.log_product_damage_changes()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF TG_OP = 'INSERT' THEN
    INSERT INTO public.product_damage_history(damage_id, company_id, user_id, action, field, new_value)
    VALUES (NEW.id, NEW.company_id, auth.uid(), 'created', NULL, NEW.status);
    RETURN NEW;
  ELSIF TG_OP = 'UPDATE' THEN
    IF NEW.status IS DISTINCT FROM OLD.status THEN
      INSERT INTO public.product_damage_history(damage_id, company_id, user_id, action, field, old_value, new_value)
      VALUES (NEW.id, NEW.company_id, auth.uid(), 'status_changed', 'status', OLD.status, NEW.status);
    END IF;
    IF NEW.motivo IS DISTINCT FROM OLD.motivo THEN
      INSERT INTO public.product_damage_history(damage_id, company_id, user_id, action, field, old_value, new_value)
      VALUES (NEW.id, NEW.company_id, auth.uid(), 'updated', 'motivo', OLD.motivo, NEW.motivo);
    END IF;
    IF NEW.descricao IS DISTINCT FROM OLD.descricao THEN
      INSERT INTO public.product_damage_history(damage_id, company_id, user_id, action, field, old_value, new_value)
      VALUES (NEW.id, NEW.company_id, auth.uid(), 'updated', 'descricao', OLD.descricao, NEW.descricao);
    END IF;
    IF NEW.observacoes IS DISTINCT FROM OLD.observacoes THEN
      INSERT INTO public.product_damage_history(damage_id, company_id, user_id, action, field, old_value, new_value)
      VALUES (NEW.id, NEW.company_id, auth.uid(), 'updated', 'observacoes', OLD.observacoes, NEW.observacoes);
    END IF;
    IF NEW.quantidade IS DISTINCT FROM OLD.quantidade THEN
      INSERT INTO public.product_damage_history(damage_id, company_id, user_id, action, field, old_value, new_value)
      VALUES (NEW.id, NEW.company_id, auth.uid(), 'updated', 'quantidade', OLD.quantidade::text, NEW.quantidade::text);
    END IF;
    IF COALESCE(array_length(NEW.fotos,1),0) IS DISTINCT FROM COALESCE(array_length(OLD.fotos,1),0) THEN
      INSERT INTO public.product_damage_history(damage_id, company_id, user_id, action, field, old_value, new_value)
      VALUES (NEW.id, NEW.company_id, auth.uid(), 'updated', 'fotos',
        COALESCE(array_length(OLD.fotos,1),0)::text, COALESCE(array_length(NEW.fotos,1),0)::text);
    END IF;
    IF jsonb_array_length(COALESCE(NEW.documentos,'[]'::jsonb)) IS DISTINCT FROM jsonb_array_length(COALESCE(OLD.documentos,'[]'::jsonb)) THEN
      INSERT INTO public.product_damage_history(damage_id, company_id, user_id, action, field, old_value, new_value)
      VALUES (NEW.id, NEW.company_id, auth.uid(), 'updated', 'documentos',
        jsonb_array_length(COALESCE(OLD.documentos,'[]'::jsonb))::text,
        jsonb_array_length(COALESCE(NEW.documentos,'[]'::jsonb))::text);
    END IF;
    RETURN NEW;
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_log_product_damage_changes ON public.product_damages;
CREATE TRIGGER trg_log_product_damage_changes
AFTER INSERT OR UPDATE ON public.product_damages
FOR EACH ROW EXECUTE FUNCTION public.log_product_damage_changes();
