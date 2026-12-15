-- Add directory fields for service invoices (prestados/tomados)
ALTER TABLE public.companies
ADD COLUMN IF NOT EXISTS diretorio_servicos_prestados TEXT,
ADD COLUMN IF NOT EXISTS diretorio_servicos_tomados TEXT;

-- Add comment for documentation
COMMENT ON COLUMN public.companies.diretorio_servicos_prestados IS 'Caminho do diretório local para notas de serviços prestados';
COMMENT ON COLUMN public.companies.diretorio_servicos_tomados IS 'Caminho do diretório local para notas de serviços tomados';