-- Tabela para histórico de valores das despesas fixas
-- Cada registro representa um valor que vigorou a partir de uma determinada competência
CREATE TABLE public.company_fixed_expense_values (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  fixed_expense_id UUID NOT NULL REFERENCES public.company_fixed_expenses(id) ON DELETE CASCADE,
  valor NUMERIC NOT NULL,
  vigencia_inicio VARCHAR(7) NOT NULL, -- formato "yyyy-MM" (ex: "2025-01")
  vigencia_fim VARCHAR(7) NULL, -- NULL significa "até hoje/indefinido"
  motivo TEXT NULL, -- Ex: "Reajuste anual", "Troca de plano"
  created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now()
);

-- Índices para performance
CREATE INDEX idx_fixed_expense_values_expense ON public.company_fixed_expense_values(fixed_expense_id);
CREATE INDEX idx_fixed_expense_values_vigencia ON public.company_fixed_expense_values(vigencia_inicio, vigencia_fim);

-- Enable RLS
ALTER TABLE public.company_fixed_expense_values ENABLE ROW LEVEL SECURITY;

-- RLS policies baseadas no mesmo padrão de company_fixed_expenses
CREATE POLICY "fixed_expense_values_select"
ON public.company_fixed_expense_values
FOR SELECT
USING (
  (EXISTS (SELECT 1 FROM profiles WHERE profiles.id = auth.uid() AND profiles.user_type = 'internal'))
  OR
  (EXISTS (
    SELECT 1 FROM company_fixed_expenses fe
    JOIN company_members cm ON cm.company_id = fe.company_id
    WHERE fe.id = fixed_expense_id AND cm.user_id = auth.uid()
  ))
);

CREATE POLICY "fixed_expense_values_insert"
ON public.company_fixed_expense_values
FOR INSERT
WITH CHECK (
  EXISTS (SELECT 1 FROM profiles WHERE profiles.id = auth.uid() AND profiles.user_type = 'internal')
);

CREATE POLICY "fixed_expense_values_update"
ON public.company_fixed_expense_values
FOR UPDATE
USING (
  EXISTS (SELECT 1 FROM profiles WHERE profiles.id = auth.uid() AND profiles.user_type = 'internal')
);

CREATE POLICY "fixed_expense_values_delete"
ON public.company_fixed_expense_values
FOR DELETE
USING (
  EXISTS (SELECT 1 FROM profiles WHERE profiles.id = auth.uid() AND profiles.user_type = 'internal')
);

-- Migrar valores atuais para a nova tabela (vigência desde a criação da despesa)
INSERT INTO public.company_fixed_expense_values (fixed_expense_id, valor, vigencia_inicio, motivo)
SELECT 
  id,
  valor,
  TO_CHAR(created_at, 'YYYY-MM'),
  'Valor inicial migrado'
FROM public.company_fixed_expenses;