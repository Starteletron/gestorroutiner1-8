
-- Routines system: templates (office-global) and company-scoped instances

-- 1. routine_templates
CREATE TABLE public.routine_templates (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  tenant_id UUID NOT NULL,
  nome TEXT NOT NULL,
  descricao TEXT,
  area TEXT NOT NULL DEFAULT 'geral',
  categoria TEXT,
  prioridade TEXT NOT NULL DEFAULT 'media',
  is_active BOOLEAN NOT NULL DEFAULT true,
  created_by UUID,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.routine_templates TO authenticated;
GRANT ALL ON public.routine_templates TO service_role;
ALTER TABLE public.routine_templates ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Internal users manage routine templates" ON public.routine_templates
  FOR ALL TO authenticated
  USING (public.is_admin(auth.uid()) OR public.is_internal_user(auth.uid()))
  WITH CHECK (public.is_admin(auth.uid()) OR public.is_internal_user(auth.uid()));

-- 2. routine_template_subtasks
CREATE TABLE public.routine_template_subtasks (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  template_id UUID NOT NULL REFERENCES public.routine_templates(id) ON DELETE CASCADE,
  titulo TEXT NOT NULL,
  descricao TEXT,
  ordem INTEGER NOT NULL DEFAULT 0,
  obrigatoria BOOLEAN NOT NULL DEFAULT false,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.routine_template_subtasks TO authenticated;
GRANT ALL ON public.routine_template_subtasks TO service_role;
ALTER TABLE public.routine_template_subtasks ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Internal users manage template subtasks" ON public.routine_template_subtasks
  FOR ALL TO authenticated
  USING (public.is_admin(auth.uid()) OR public.is_internal_user(auth.uid()))
  WITH CHECK (public.is_admin(auth.uid()) OR public.is_internal_user(auth.uid()));

-- 3. company_routines
CREATE TABLE public.company_routines (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  company_id UUID NOT NULL REFERENCES public.companies(id) ON DELETE CASCADE,
  template_id UUID REFERENCES public.routine_templates(id) ON DELETE SET NULL,
  tenant_id UUID,
  nome TEXT NOT NULL,
  descricao TEXT,
  area TEXT NOT NULL DEFAULT 'geral',
  categoria TEXT,
  prioridade TEXT NOT NULL DEFAULT 'media',
  responsavel_user_id UUID,
  is_active BOOLEAN NOT NULL DEFAULT true,
  created_by UUID,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.company_routines TO authenticated;
GRANT ALL ON public.company_routines TO service_role;
ALTER TABLE public.company_routines ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Access company routines" ON public.company_routines
  FOR ALL TO authenticated
  USING (
    public.is_admin(auth.uid())
    OR public.is_internal_user(auth.uid())
    OR public.is_responsible_for_company(auth.uid(), company_id)
    OR public.is_member_of_company_or_parent(auth.uid(), company_id)
  )
  WITH CHECK (
    public.is_admin(auth.uid())
    OR public.is_internal_user(auth.uid())
    OR public.is_responsible_for_company(auth.uid(), company_id)
  );

-- 4. company_routine_subtasks
CREATE TABLE public.company_routine_subtasks (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  routine_id UUID NOT NULL REFERENCES public.company_routines(id) ON DELETE CASCADE,
  titulo TEXT NOT NULL,
  descricao TEXT,
  ordem INTEGER NOT NULL DEFAULT 0,
  obrigatoria BOOLEAN NOT NULL DEFAULT false,
  status TEXT NOT NULL DEFAULT 'pendente',
  concluida_em TIMESTAMPTZ,
  concluida_por UUID,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.company_routine_subtasks TO authenticated;
GRANT ALL ON public.company_routine_subtasks TO service_role;
ALTER TABLE public.company_routine_subtasks ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Access routine subtasks via parent" ON public.company_routine_subtasks
  FOR ALL TO authenticated
  USING (EXISTS (
    SELECT 1 FROM public.company_routines cr
    WHERE cr.id = routine_id AND (
      public.is_admin(auth.uid())
      OR public.is_internal_user(auth.uid())
      OR public.is_responsible_for_company(auth.uid(), cr.company_id)
      OR public.is_member_of_company_or_parent(auth.uid(), cr.company_id)
    )
  ))
  WITH CHECK (EXISTS (
    SELECT 1 FROM public.company_routines cr
    WHERE cr.id = routine_id AND (
      public.is_admin(auth.uid())
      OR public.is_internal_user(auth.uid())
      OR public.is_responsible_for_company(auth.uid(), cr.company_id)
    )
  ));

-- 5. company_routine_attachments
CREATE TABLE public.company_routine_attachments (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  routine_id UUID NOT NULL REFERENCES public.company_routines(id) ON DELETE CASCADE,
  subtask_id UUID REFERENCES public.company_routine_subtasks(id) ON DELETE CASCADE,
  nome_arquivo TEXT NOT NULL,
  storage_path TEXT NOT NULL,
  uploaded_by UUID,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.company_routine_attachments TO authenticated;
GRANT ALL ON public.company_routine_attachments TO service_role;
ALTER TABLE public.company_routine_attachments ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Access routine attachments via parent" ON public.company_routine_attachments
  FOR ALL TO authenticated
  USING (EXISTS (
    SELECT 1 FROM public.company_routines cr
    WHERE cr.id = routine_id AND (
      public.is_admin(auth.uid())
      OR public.is_internal_user(auth.uid())
      OR public.is_responsible_for_company(auth.uid(), cr.company_id)
      OR public.is_member_of_company_or_parent(auth.uid(), cr.company_id)
    )
  ))
  WITH CHECK (EXISTS (
    SELECT 1 FROM public.company_routines cr
    WHERE cr.id = routine_id AND (
      public.is_admin(auth.uid())
      OR public.is_internal_user(auth.uid())
      OR public.is_responsible_for_company(auth.uid(), cr.company_id)
    )
  ));

-- updated_at triggers
CREATE TRIGGER trg_routine_templates_updated BEFORE UPDATE ON public.routine_templates
  FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();
CREATE TRIGGER trg_company_routines_updated BEFORE UPDATE ON public.company_routines
  FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();
CREATE TRIGGER trg_company_routine_subtasks_updated BEFORE UPDATE ON public.company_routine_subtasks
  FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

-- Helper to apply a template to a company (snapshot subtasks)
CREATE OR REPLACE FUNCTION public.apply_routine_template_to_company(_template_id UUID, _company_id UUID)
RETURNS UUID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_routine_id UUID;
  v_tpl RECORD;
BEGIN
  IF NOT (public.is_admin(auth.uid()) OR public.is_internal_user(auth.uid()) OR public.is_responsible_for_company(auth.uid(), _company_id)) THEN
    RAISE EXCEPTION 'Access denied';
  END IF;
  SELECT * INTO v_tpl FROM public.routine_templates WHERE id = _template_id;
  IF v_tpl IS NULL THEN RAISE EXCEPTION 'Template not found'; END IF;

  INSERT INTO public.company_routines(company_id, template_id, tenant_id, nome, descricao, area, categoria, prioridade, created_by)
  VALUES (_company_id, _template_id, v_tpl.tenant_id, v_tpl.nome, v_tpl.descricao, v_tpl.area, v_tpl.categoria, v_tpl.prioridade, auth.uid())
  RETURNING id INTO v_routine_id;

  INSERT INTO public.company_routine_subtasks(routine_id, titulo, descricao, ordem, obrigatoria)
  SELECT v_routine_id, titulo, descricao, ordem, obrigatoria
  FROM public.routine_template_subtasks WHERE template_id = _template_id
  ORDER BY ordem;

  RETURN v_routine_id;
END;
$$;
