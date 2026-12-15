
CREATE TABLE public.internal_demands (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid,
  departamento text NOT NULL DEFAULT 'contabil',
  titulo text NOT NULL,
  descricao text,
  prioridade text NOT NULL DEFAULT 'media',
  status text NOT NULL DEFAULT 'pendente',
  categoria text,
  prazo timestamptz,
  company_id uuid REFERENCES public.companies(id) ON DELETE SET NULL,
  criado_por uuid NOT NULL,
  responsavel_id uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  concluido_em timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

GRANT SELECT, INSERT, UPDATE, DELETE ON public.internal_demands TO authenticated;
GRANT ALL ON public.internal_demands TO service_role;

ALTER TABLE public.internal_demands ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Admins manage internal demands"
ON public.internal_demands
FOR ALL
TO authenticated
USING (public.has_role(auth.uid(), 'socio_admin') OR public.has_role(auth.uid(), 'super_admin'))
WITH CHECK (public.has_role(auth.uid(), 'socio_admin') OR public.has_role(auth.uid(), 'super_admin'));

CREATE POLICY "Department members view their demands"
ON public.internal_demands
FOR SELECT
TO authenticated
USING (
  responsavel_id = auth.uid()
  OR criado_por = auth.uid()
  OR EXISTS (
    SELECT 1 FROM public.user_departments ud
    WHERE ud.user_id = auth.uid() AND ud.departamento::text = internal_demands.departamento
  )
  OR EXISTS (
    SELECT 1 FROM public.profiles p
    WHERE p.id = auth.uid() AND p.departamento::text = internal_demands.departamento
  )
);

CREATE POLICY "Responsible can update own demand"
ON public.internal_demands
FOR UPDATE
TO authenticated
USING (responsavel_id = auth.uid())
WITH CHECK (responsavel_id = auth.uid());

CREATE TRIGGER trg_internal_demands_updated_at
BEFORE UPDATE ON public.internal_demands
FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

CREATE INDEX idx_internal_demands_dept ON public.internal_demands(departamento);
CREATE INDEX idx_internal_demands_responsavel ON public.internal_demands(responsavel_id);
CREATE INDEX idx_internal_demands_status ON public.internal_demands(status);
