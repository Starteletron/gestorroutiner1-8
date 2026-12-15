-- Add legal and internal deadline fields to company_processes
ALTER TABLE public.company_processes
ADD COLUMN IF NOT EXISTS prazo_legal DATE,
ADD COLUMN IF NOT EXISTS prazo_interno DATE,
ADD COLUMN IF NOT EXISTS multa_aplicada BOOLEAN DEFAULT false,
ADD COLUMN IF NOT EXISTS valor_multa DECIMAL(10,2);

-- Add comment to explain fields
COMMENT ON COLUMN public.company_processes.prazo_legal IS 'Prazo legal determinado pelo governo - após esse prazo há multa';
COMMENT ON COLUMN public.company_processes.prazo_interno IS 'Prazo interno da empresa para conclusão';
COMMENT ON COLUMN public.company_processes.multa_aplicada IS 'Indica se houve multa por atraso';
COMMENT ON COLUMN public.company_processes.valor_multa IS 'Valor da multa aplicada se houver atraso';