-- Add tipo_atividade column to companies table
ALTER TABLE public.companies 
ADD COLUMN tipo_atividade text DEFAULT 'mista' CHECK (tipo_atividade IN ('comercio', 'servico', 'mista'));

-- Add comment for documentation
COMMENT ON COLUMN public.companies.tipo_atividade IS 'Tipo de atividade da empresa: comercio, servico ou mista';

-- Add categoria for nota fiscal in CATEGORIES for client_requests
-- The nota_fiscal_servico category will be handled in code