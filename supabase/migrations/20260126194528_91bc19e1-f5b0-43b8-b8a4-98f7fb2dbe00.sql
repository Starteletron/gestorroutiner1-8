-- Adicionar coluna para código da empresa no Domínio
ALTER TABLE public.companies 
ADD COLUMN IF NOT EXISTS codigo_dominio VARCHAR(50);

-- Criar índice para busca rápida pelo código
CREATE INDEX IF NOT EXISTS idx_companies_codigo_dominio ON public.companies(codigo_dominio);

COMMENT ON COLUMN public.companies.codigo_dominio IS 'Código da empresa no sistema Domínio';