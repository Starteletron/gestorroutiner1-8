-- Create table for financial workflow executions (bank statement tasks)
CREATE TABLE public.financeiro_extrato_executions (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  company_id UUID NOT NULL REFERENCES public.companies(id) ON DELETE CASCADE,
  competence_id UUID NOT NULL REFERENCES public.competences(id) ON DELETE CASCADE,
  task_code TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'pendente',
  concluido_em TIMESTAMP WITH TIME ZONE,
  concluido_por UUID,
  observacao TEXT,
  created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
  updated_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
  UNIQUE(company_id, competence_id, task_code)
);

-- Enable RLS
ALTER TABLE public.financeiro_extrato_executions ENABLE ROW LEVEL SECURITY;

-- Create policies
CREATE POLICY "Users can view executions for companies they can access"
ON public.financeiro_extrato_executions
FOR SELECT
USING (public.can_access_company(auth.uid(), company_id));

CREATE POLICY "Internal users can manage executions"
ON public.financeiro_extrato_executions
FOR ALL
USING (public.is_internal_user(auth.uid()));

-- Create index for faster lookups
CREATE INDEX idx_financeiro_extrato_executions_company_competence 
ON public.financeiro_extrato_executions(company_id, competence_id);

-- Add trigger for updated_at
CREATE TRIGGER update_financeiro_extrato_executions_updated_at
BEFORE UPDATE ON public.financeiro_extrato_executions
FOR EACH ROW
EXECUTE FUNCTION public.update_updated_at_column();