-- Add column for initial DIEF value on companies table
ALTER TABLE public.companies 
ADD COLUMN IF NOT EXISTS ultima_dief_valor DECIMAL(15,2) DEFAULT NULL,
ADD COLUMN IF NOT EXISTS ultima_dief_competencia TEXT DEFAULT NULL;

-- Add comment explaining the columns
COMMENT ON COLUMN public.companies.ultima_dief_valor IS 'Valor da última DIEF informada manualmente (usado quando empresa não tem obrigação DIEF mensal)';
COMMENT ON COLUMN public.companies.ultima_dief_competencia IS 'Competência da última DIEF informada (formato YYYY-MM)';