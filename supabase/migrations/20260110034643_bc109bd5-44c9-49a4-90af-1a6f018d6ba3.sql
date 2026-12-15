-- Adicionar campos específicos para abertura de empresa
ALTER TABLE public.company_processes 
ADD COLUMN IF NOT EXISTS socio_nome_completo TEXT,
ADD COLUMN IF NOT EXISTS socio_cpf TEXT,
ADD COLUMN IF NOT EXISTS socio_rg TEXT,
ADD COLUMN IF NOT EXISTS socio_email TEXT,
ADD COLUMN IF NOT EXISTS socio_telefone TEXT,
ADD COLUMN IF NOT EXISTS socio_senha_gov TEXT,
ADD COLUMN IF NOT EXISTS socio_titulo_eleitor TEXT,
ADD COLUMN IF NOT EXISTS inscricao_imobiliaria TEXT,
ADD COLUMN IF NOT EXISTS cnaes_pretendidos TEXT,
ADD COLUMN IF NOT EXISTS possui_certificado_digital BOOLEAN DEFAULT false,
ADD COLUMN IF NOT EXISTS certificado_tipo TEXT,
ADD COLUMN IF NOT EXISTS certificado_titular TEXT,
ADD COLUMN IF NOT EXISTS certificado_validade DATE;