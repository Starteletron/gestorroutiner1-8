-- Adicionar campos de diretórios na tabela companies
ALTER TABLE public.companies 
ADD COLUMN IF NOT EXISTS diretorio_raiz TEXT,
ADD COLUMN IF NOT EXISTS diretorio_contabil TEXT,
ADD COLUMN IF NOT EXISTS diretorio_fiscal TEXT,
ADD COLUMN IF NOT EXISTS diretorio_obrigacoes TEXT,
ADD COLUMN IF NOT EXISTS diretorio_impostos TEXT,
ADD COLUMN IF NOT EXISTS diretorio_certidoes TEXT,
ADD COLUMN IF NOT EXISTS diretorio_pessoal TEXT;

-- Comentários para documentação
COMMENT ON COLUMN public.companies.diretorio_raiz IS 'Caminho local da pasta raiz da empresa (ex: G:\Meu Drive\EMPRESA_X)';
COMMENT ON COLUMN public.companies.diretorio_contabil IS 'Caminho local da pasta contábil';
COMMENT ON COLUMN public.companies.diretorio_fiscal IS 'Caminho local da pasta fiscal';
COMMENT ON COLUMN public.companies.diretorio_obrigacoes IS 'Caminho local da pasta de obrigações fiscais';
COMMENT ON COLUMN public.companies.diretorio_impostos IS 'Caminho local da pasta de impostos';
COMMENT ON COLUMN public.companies.diretorio_certidoes IS 'Caminho local da pasta de certidões';
COMMENT ON COLUMN public.companies.diretorio_pessoal IS 'Caminho local da pasta de departamento pessoal';