
ALTER TYPE public.app_role ADD VALUE IF NOT EXISTS 'cliente_colaborador';

ALTER TABLE public.employees
  ADD COLUMN IF NOT EXISTS food_allowance NUMERIC DEFAULT 0,
  ADD COLUMN IF NOT EXISTS transport_allowance NUMERIC DEFAULT 0;

ALTER TABLE public.competences
  ADD COLUMN IF NOT EXISTS company_id UUID REFERENCES public.companies(id) ON DELETE CASCADE;

CREATE INDEX IF NOT EXISTS competences_company_id_idx ON public.competences(company_id);
