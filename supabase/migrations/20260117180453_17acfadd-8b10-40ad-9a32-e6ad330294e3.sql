-- Adicionar campos para diferenciar tipo de colaborador (CLT vs Prestador)
ALTER TABLE public.employees 
ADD COLUMN IF NOT EXISTS tipo_colaborador VARCHAR(20) DEFAULT 'clt' CHECK (tipo_colaborador IN ('clt', 'prestador'));

-- Campos para Prestador de Serviço (PJ/MEI)
ALTER TABLE public.employees 
ADD COLUMN IF NOT EXISTS prestador_tipo VARCHAR(10) CHECK (prestador_tipo IN ('pj', 'mei'));

ALTER TABLE public.employees 
ADD COLUMN IF NOT EXISTS cnpj VARCHAR(18);

ALTER TABLE public.employees 
ADD COLUMN IF NOT EXISTS razao_social VARCHAR(255);

ALTER TABLE public.employees 
ADD COLUMN IF NOT EXISTS nome_fantasia VARCHAR(255);

ALTER TABLE public.employees 
ADD COLUMN IF NOT EXISTS inscricao_municipal VARCHAR(50);

ALTER TABLE public.employees 
ADD COLUMN IF NOT EXISTS data_inicio_contrato DATE;

ALTER TABLE public.employees 
ADD COLUMN IF NOT EXISTS data_fim_contrato DATE;

ALTER TABLE public.employees 
ADD COLUMN IF NOT EXISTS valor_contrato NUMERIC(12, 2);

-- Campos adicionais para CLT (dados de admissão)
ALTER TABLE public.employees 
ADD COLUMN IF NOT EXISTS estado_civil VARCHAR(20);

ALTER TABLE public.employees 
ADD COLUMN IF NOT EXISTS nacionalidade VARCHAR(50) DEFAULT 'Brasileira';

ALTER TABLE public.employees 
ADD COLUMN IF NOT EXISTS naturalidade VARCHAR(100);

ALTER TABLE public.employees 
ADD COLUMN IF NOT EXISTS nome_mae VARCHAR(255);

ALTER TABLE public.employees 
ADD COLUMN IF NOT EXISTS nome_pai VARCHAR(255);

ALTER TABLE public.employees 
ADD COLUMN IF NOT EXISTS titulo_eleitor VARCHAR(20);

ALTER TABLE public.employees 
ADD COLUMN IF NOT EXISTS titulo_zona VARCHAR(10);

ALTER TABLE public.employees 
ADD COLUMN IF NOT EXISTS titulo_secao VARCHAR(10);

ALTER TABLE public.employees 
ADD COLUMN IF NOT EXISTS reservista VARCHAR(20);

ALTER TABLE public.employees 
ADD COLUMN IF NOT EXISTS reservista_categoria VARCHAR(10);

ALTER TABLE public.employees 
ADD COLUMN IF NOT EXISTS cnh_numero VARCHAR(20);

ALTER TABLE public.employees 
ADD COLUMN IF NOT EXISTS cnh_categoria VARCHAR(5);

ALTER TABLE public.employees 
ADD COLUMN IF NOT EXISTS cnh_validade DATE;

ALTER TABLE public.employees 
ADD COLUMN IF NOT EXISTS escolaridade VARCHAR(50);

ALTER TABLE public.employees 
ADD COLUMN IF NOT EXISTS rg_orgao_emissor VARCHAR(20);

ALTER TABLE public.employees 
ADD COLUMN IF NOT EXISTS rg_uf VARCHAR(2);

ALTER TABLE public.employees 
ADD COLUMN IF NOT EXISTS rg_data_emissao DATE;

ALTER TABLE public.employees 
ADD COLUMN IF NOT EXISTS ctps_uf VARCHAR(2);

ALTER TABLE public.employees 
ADD COLUMN IF NOT EXISTS ctps_data_emissao DATE;

ALTER TABLE public.employees 
ADD COLUMN IF NOT EXISTS cbo VARCHAR(20);

ALTER TABLE public.employees 
ADD COLUMN IF NOT EXISTS jornada_trabalho VARCHAR(100);

ALTER TABLE public.employees 
ADD COLUMN IF NOT EXISTS horario_trabalho VARCHAR(100);

ALTER TABLE public.employees 
ADD COLUMN IF NOT EXISTS tipo_salario VARCHAR(20) DEFAULT 'mensal';

ALTER TABLE public.employees 
ADD COLUMN IF NOT EXISTS vale_transporte BOOLEAN DEFAULT false;

ALTER TABLE public.employees 
ADD COLUMN IF NOT EXISTS dependentes INTEGER DEFAULT 0;

ALTER TABLE public.employees 
ADD COLUMN IF NOT EXISTS banco_pix VARCHAR(100);

ALTER TABLE public.employees 
ADD COLUMN IF NOT EXISTS sexo VARCHAR(1) CHECK (sexo IN ('M', 'F'));

ALTER TABLE public.employees 
ADD COLUMN IF NOT EXISTS endereco_complemento VARCHAR(100);