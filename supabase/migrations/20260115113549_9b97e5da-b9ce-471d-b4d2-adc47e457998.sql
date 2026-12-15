-- Add due date column to companies table for payment control
ALTER TABLE public.companies
ADD COLUMN IF NOT EXISTS dia_vencimento_honorario integer;

-- Add a comment explaining the column
COMMENT ON COLUMN public.companies.dia_vencimento_honorario IS 'Dia do mês em que o honorário do cliente vence (1-31)';