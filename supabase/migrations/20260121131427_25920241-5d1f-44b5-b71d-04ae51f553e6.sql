-- Tabela para armazenar Capital de Giro e Caixa da Empresa por competência
CREATE TABLE public.company_monthly_balances (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  company_id UUID NOT NULL REFERENCES public.companies(id) ON DELETE CASCADE,
  competencia VARCHAR(7) NOT NULL, -- formato: YYYY-MM
  capital_de_giro NUMERIC(15,2) DEFAULT 0,
  caixa_empresa NUMERIC(15,2) DEFAULT 0,
  observacao TEXT,
  created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
  updated_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
  created_by UUID,
  
  -- Garantir apenas um registro por empresa/mês
  UNIQUE(company_id, competencia)
);

-- Enable RLS
ALTER TABLE public.company_monthly_balances ENABLE ROW LEVEL SECURITY;

-- Policies - usuários autenticados podem gerenciar
CREATE POLICY "Authenticated users can view monthly balances"
ON public.company_monthly_balances
FOR SELECT
USING (auth.uid() IS NOT NULL);

CREATE POLICY "Authenticated users can insert monthly balances"
ON public.company_monthly_balances
FOR INSERT
WITH CHECK (auth.uid() IS NOT NULL);

CREATE POLICY "Authenticated users can update monthly balances"
ON public.company_monthly_balances
FOR UPDATE
USING (auth.uid() IS NOT NULL);

-- Trigger para updated_at
CREATE TRIGGER update_company_monthly_balances_updated_at
BEFORE UPDATE ON public.company_monthly_balances
FOR EACH ROW
EXECUTE FUNCTION public.update_updated_at_column();