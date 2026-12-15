-- Adicionar campos para suporte a Pessoa Física na tabela companies
ALTER TABLE public.companies 
  ADD COLUMN IF NOT EXISTS tipo_pessoa TEXT NOT NULL DEFAULT 'PJ' CHECK (tipo_pessoa IN ('PF', 'PJ')),
  ADD COLUMN IF NOT EXISTS cpf TEXT,
  ADD COLUMN IF NOT EXISTS rg TEXT,
  ADD COLUMN IF NOT EXISTS data_nascimento DATE,
  ADD COLUMN IF NOT EXISTS profissao TEXT,
  ADD COLUMN IF NOT EXISTS estado_civil TEXT,
  ADD COLUMN IF NOT EXISTS nome_completo TEXT;

-- Criar índice para busca por tipo
CREATE INDEX IF NOT EXISTS idx_companies_tipo_pessoa ON public.companies(tipo_pessoa);

-- Criar índice para busca por CPF
CREATE INDEX IF NOT EXISTS idx_companies_cpf ON public.companies(cpf);

-- Comentário para documentação
COMMENT ON COLUMN public.companies.tipo_pessoa IS 'PF = Pessoa Física, PJ = Pessoa Jurídica';
COMMENT ON COLUMN public.companies.cpf IS 'CPF para clientes Pessoa Física';
COMMENT ON COLUMN public.companies.nome_completo IS 'Nome completo para Pessoa Física (substitui razao_social na exibição)';