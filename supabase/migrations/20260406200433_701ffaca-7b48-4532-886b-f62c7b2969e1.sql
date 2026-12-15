
CREATE TABLE public.employee_bonuses (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  employee_id UUID NOT NULL REFERENCES public.employees(id) ON DELETE CASCADE,
  company_id UUID NOT NULL REFERENCES public.companies(id) ON DELETE CASCADE,
  competencia VARCHAR(7) NOT NULL,
  descricao VARCHAR(200) NOT NULL,
  valor NUMERIC NOT NULL DEFAULT 0,
  tipo VARCHAR(50) NOT NULL DEFAULT 'bonus',
  observacao TEXT,
  created_by UUID,
  created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
  updated_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now()
);

CREATE INDEX idx_employee_bonuses_company_competencia ON public.employee_bonuses(company_id, competencia);
CREATE INDEX idx_employee_bonuses_employee ON public.employee_bonuses(employee_id);

ALTER TABLE public.employee_bonuses ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Internal users can manage employee bonuses"
ON public.employee_bonuses FOR ALL
TO authenticated
USING (
  public.is_internal_user(auth.uid())
  AND EXISTS (
    SELECT 1 FROM public.companies c
    JOIN public.profiles p ON p.tenant_id = c.tenant_id
    WHERE c.id = employee_bonuses.company_id AND p.id = auth.uid()
  )
)
WITH CHECK (
  public.is_internal_user(auth.uid())
  AND EXISTS (
    SELECT 1 FROM public.companies c
    JOIN public.profiles p ON p.tenant_id = c.tenant_id
    WHERE c.id = employee_bonuses.company_id AND p.id = auth.uid()
  )
);

CREATE TRIGGER update_employee_bonuses_updated_at
BEFORE UPDATE ON public.employee_bonuses
FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();
