
CREATE TABLE public.demand_subtasks (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  demand_id UUID NOT NULL REFERENCES public.company_demands(id) ON DELETE CASCADE,
  titulo TEXT NOT NULL,
  concluida BOOLEAN NOT NULL DEFAULT false,
  ordem INTEGER NOT NULL DEFAULT 0,
  concluida_em TIMESTAMPTZ,
  concluida_por UUID,
  criado_por UUID,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX idx_demand_subtasks_demand_id ON public.demand_subtasks(demand_id);

GRANT SELECT, INSERT, UPDATE, DELETE ON public.demand_subtasks TO authenticated;
GRANT ALL ON public.demand_subtasks TO service_role;

ALTER TABLE public.demand_subtasks ENABLE ROW LEVEL SECURITY;

-- Mirror access from parent demand: anyone who can see the demand can manage its subtasks
CREATE POLICY "View subtasks if can view demand"
  ON public.demand_subtasks FOR SELECT
  TO authenticated
  USING (EXISTS (SELECT 1 FROM public.company_demands d WHERE d.id = demand_id));

CREATE POLICY "Insert subtasks if can view demand"
  ON public.demand_subtasks FOR INSERT
  TO authenticated
  WITH CHECK (EXISTS (SELECT 1 FROM public.company_demands d WHERE d.id = demand_id));

CREATE POLICY "Update subtasks if can view demand"
  ON public.demand_subtasks FOR UPDATE
  TO authenticated
  USING (EXISTS (SELECT 1 FROM public.company_demands d WHERE d.id = demand_id))
  WITH CHECK (EXISTS (SELECT 1 FROM public.company_demands d WHERE d.id = demand_id));

CREATE POLICY "Delete subtasks if can view demand"
  ON public.demand_subtasks FOR DELETE
  TO authenticated
  USING (EXISTS (SELECT 1 FROM public.company_demands d WHERE d.id = demand_id));

CREATE TRIGGER update_demand_subtasks_updated_at
  BEFORE UPDATE ON public.demand_subtasks
  FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();
