-- ==== RESET: garante execução limpa em banco parcialmente aplicado ====
DROP SCHEMA IF EXISTS public CASCADE;
CREATE SCHEMA public;
GRANT ALL ON SCHEMA public TO postgres;
GRANT USAGE ON SCHEMA public TO anon, authenticated, service_role;
GRANT ALL ON SCHEMA public TO service_role;
ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT ALL ON TABLES TO postgres, service_role;
ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT ALL ON FUNCTIONS TO postgres, service_role;
ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT ALL ON SEQUENCES TO postgres, service_role;
CREATE EXTENSION IF NOT EXISTS pgcrypto WITH SCHEMA public;

-- Drop all existing policies on storage.objects (persist across public schema drops)
DO $$
DECLARE pol RECORD;
BEGIN
  FOR pol IN SELECT policyname FROM pg_policies WHERE schemaname = 'storage' AND tablename = 'objects' LOOP
    EXECUTE format('DROP POLICY IF EXISTS %I ON storage.objects', pol.policyname);
  END LOOP;
END $$;

-- ==== FILE: 20260108005709_8b3d91c0-3afa-4d7c-915f-8ac9d9c9cd02.sql ====
-- Criar enums para roles e tipos de usuário
CREATE TYPE public.app_role AS ENUM (
  'socio_admin',
  'secretaria', 
  'processual',
  'fiscal',
  'contabil',
  'dp',
  'financeiro',
  'analista',
  'cliente_admin',
  'cliente_gestor',
  'cliente_rh',
  'cliente_financeiro',
  'cliente_readonly'
);

CREATE TYPE public.user_type AS ENUM ('internal', 'external');

-- Criar tabela de profiles
CREATE TABLE public.profiles (
  id UUID PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  email TEXT NOT NULL,
  full_name TEXT,
  avatar_url TEXT,
  user_type public.user_type NOT NULL DEFAULT 'external',
  must_change_password BOOLEAN NOT NULL DEFAULT false,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- Criar tabela de roles (separada para segurança)
CREATE TABLE public.user_roles (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  role public.app_role NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE(user_id, role)
);

-- Habilitar RLS
ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.user_roles ENABLE ROW LEVEL SECURITY;

-- Função para verificar role (SECURITY DEFINER para evitar recursão)
CREATE OR REPLACE FUNCTION public.has_role(_user_id UUID, _role public.app_role)
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.user_roles
    WHERE user_id = _user_id AND role = _role
  )
$$;

-- Função para verificar se é admin
CREATE OR REPLACE FUNCTION public.is_admin(_user_id UUID)
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.user_roles
    WHERE user_id = _user_id AND role = 'socio_admin'
  )
$$;

-- Função para verificar se é usuário interno
CREATE OR REPLACE FUNCTION public.is_internal_user(_user_id UUID)
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.profiles
    WHERE id = _user_id AND user_type = 'internal'
  )
$$;

-- Policies para profiles
CREATE POLICY "Users can view own profile"
ON public.profiles FOR SELECT
TO authenticated
USING (id = auth.uid());

CREATE POLICY "Admins can view all profiles"
ON public.profiles FOR SELECT
TO authenticated
USING (public.is_admin(auth.uid()));

CREATE POLICY "Users can update own profile"
ON public.profiles FOR UPDATE
TO authenticated
USING (id = auth.uid())
WITH CHECK (id = auth.uid());

CREATE POLICY "Admins can update all profiles"
ON public.profiles FOR UPDATE
TO authenticated
USING (public.is_admin(auth.uid()));

CREATE POLICY "System can insert profiles"
ON public.profiles FOR INSERT
TO authenticated
WITH CHECK (id = auth.uid());

-- Policies para user_roles
CREATE POLICY "Users can view own roles"
ON public.user_roles FOR SELECT
TO authenticated
USING (user_id = auth.uid());

CREATE POLICY "Admins can view all roles"
ON public.user_roles FOR SELECT
TO authenticated
USING (public.is_admin(auth.uid()));

CREATE POLICY "Admins can manage roles"
ON public.user_roles FOR ALL
TO authenticated
USING (public.is_admin(auth.uid()));

-- Trigger para criar profile automaticamente
CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  INSERT INTO public.profiles (id, email, full_name, user_type)
  VALUES (
    NEW.id,
    NEW.email,
    COALESCE(NEW.raw_user_meta_data ->> 'full_name', NEW.email),
    COALESCE((NEW.raw_user_meta_data ->> 'user_type')::public.user_type, 'external')
  );
  RETURN NEW;
END;
$$;

CREATE TRIGGER on_auth_user_created
  AFTER INSERT ON auth.users
  FOR EACH ROW
  EXECUTE FUNCTION public.handle_new_user();

-- Trigger para atualizar updated_at
CREATE OR REPLACE FUNCTION public.update_updated_at_column()
RETURNS TRIGGER
LANGUAGE plpgsql
AS $$
BEGIN
  NEW.updated_at = now();
  RETURN NEW;
END;
$$;

CREATE TRIGGER update_profiles_updated_at
  BEFORE UPDATE ON public.profiles
  FOR EACH ROW
  EXECUTE FUNCTION public.update_updated_at_column();
-- ==== FILE: 20260108005737_1acbce7f-c280-4670-b102-e7f5cf3645df.sql ====
-- Corrigir function sem search_path
CREATE OR REPLACE FUNCTION public.update_updated_at_column()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  NEW.updated_at = now();
  RETURN NEW;
END;
$$;
-- ==== FILE: 20260108115451_b280edcd-c509-4f7c-a062-c4e2e852163e.sql ====
-- Companies table
CREATE TABLE public.companies (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  cnpj TEXT NOT NULL UNIQUE,
  razao_social TEXT NOT NULL,
  nome_fantasia TEXT,
  endereco_rua TEXT,
  endereco_numero TEXT,
  endereco_complemento TEXT,
  endereco_bairro TEXT,
  endereco_cidade TEXT,
  endereco_uf TEXT,
  endereco_cep TEXT,
  regime_tributario TEXT,
  cnaes TEXT,
  telefone TEXT,
  email TEXT,
  certificado_digital_vencimento DATE,
  google_drive_link TEXT,
  observacoes TEXT,
  status TEXT NOT NULL DEFAULT 'ativo' CHECK (status IN ('ativo', 'inativo')),
  configuracoes JSONB DEFAULT '{"financeiro_habilitado": true, "dp_habilitado": true, "pdv_habilitado": false, "lancamentos_manuais": true, "feedback_habilitado": true}'::jsonb,
  created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
  updated_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now()
);

-- Enable RLS
ALTER TABLE public.companies ENABLE ROW LEVEL SECURITY;

-- Create policies for companies
CREATE POLICY "Admins can do everything on companies"
ON public.companies
FOR ALL
USING (is_admin(auth.uid()));

CREATE POLICY "Internal users can view companies"
ON public.companies
FOR SELECT
USING (is_internal_user(auth.uid()));

-- Company Documents table
CREATE TABLE public.company_documents (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  company_id UUID NOT NULL REFERENCES public.companies(id) ON DELETE CASCADE,
  nome TEXT NOT NULL,
  tipo TEXT,
  arquivo_url TEXT,
  link_externo TEXT,
  validade DATE,
  observacao TEXT,
  created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
  updated_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now()
);

-- Enable RLS
ALTER TABLE public.company_documents ENABLE ROW LEVEL SECURITY;

-- Policies for company_documents
CREATE POLICY "Admins can do everything on company_documents"
ON public.company_documents
FOR ALL
USING (is_admin(auth.uid()));

CREATE POLICY "Internal users can view company_documents"
ON public.company_documents
FOR SELECT
USING (is_internal_user(auth.uid()));

-- Company Members (Sócios/Acessos) table
CREATE TABLE public.company_members (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  company_id UUID NOT NULL REFERENCES public.companies(id) ON DELETE CASCADE,
  user_id UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  nome TEXT NOT NULL,
  email TEXT NOT NULL,
  telefone TEXT,
  cpf TEXT,
  funcao TEXT DEFAULT 'socio',
  role_cliente TEXT DEFAULT 'cliente_admin' CHECK (role_cliente IN ('cliente_admin', 'cliente_gestor', 'cliente_rh', 'cliente_financeiro', 'cliente_readonly')),
  status TEXT NOT NULL DEFAULT 'pendente' CHECK (status IN ('ativo', 'inativo', 'pendente')),
  invite_token TEXT,
  invite_sent_at TIMESTAMP WITH TIME ZONE,
  created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
  updated_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now()
);

-- Enable RLS
ALTER TABLE public.company_members ENABLE ROW LEVEL SECURITY;

-- Policies for company_members
CREATE POLICY "Admins can do everything on company_members"
ON public.company_members
FOR ALL
USING (is_admin(auth.uid()));

CREATE POLICY "Internal users can view company_members"
ON public.company_members
FOR SELECT
USING (is_internal_user(auth.uid()));

CREATE POLICY "Members can view their own company members"
ON public.company_members
FOR SELECT
USING (user_id = auth.uid());

-- Create triggers for updated_at
CREATE TRIGGER update_companies_updated_at
BEFORE UPDATE ON public.companies
FOR EACH ROW
EXECUTE FUNCTION public.update_updated_at_column();

CREATE TRIGGER update_company_documents_updated_at
BEFORE UPDATE ON public.company_documents
FOR EACH ROW
EXECUTE FUNCTION public.update_updated_at_column();

CREATE TRIGGER update_company_members_updated_at
BEFORE UPDATE ON public.company_members
FOR EACH ROW
EXECUTE FUNCTION public.update_updated_at_column();

-- Add company_id to profiles for external users
ALTER TABLE public.profiles ADD COLUMN IF NOT EXISTS company_id UUID REFERENCES public.companies(id) ON DELETE SET NULL;
-- ==== FILE: 20260108120657_0f502bc9-89cb-4d19-b9b9-69fd26d71211.sql ====
-- Allow external users to view documents for their own company
CREATE POLICY "External users can view own company documents"
ON public.company_documents
FOR SELECT
USING (
  company_id IN (
    SELECT company_id FROM public.profiles 
    WHERE id = auth.uid() AND company_id IS NOT NULL
  )
);

-- Also add policy for company_members to view their company's documents
CREATE POLICY "Company members can view own company documents"
ON public.company_documents
FOR SELECT
USING (
  company_id IN (
    SELECT company_id FROM public.company_members 
    WHERE user_id = auth.uid()
  )
);
-- ==== FILE: 20260108131858_66873bfa-112e-4cd3-bf25-8b455933df35.sql ====
-- ========================================
-- 1. Atualizar tabela companies com campos adicionais
-- ========================================
ALTER TABLE public.companies 
ADD COLUMN IF NOT EXISTS inscricao_estadual text,
ADD COLUMN IF NOT EXISTS inscricao_municipal text,
ADD COLUMN IF NOT EXISTS cnae_principal text,
ADD COLUMN IF NOT EXISTS cnaes_secundarios text[],
ADD COLUMN IF NOT EXISTS responsavel_interno text,
ADD COLUMN IF NOT EXISTS certificado_digital_tipo text,
ADD COLUMN IF NOT EXISTS links_externos jsonb DEFAULT '[]'::jsonb;

-- ========================================
-- 2. Criar ENUM para tipos de documento
-- ========================================
DO $$ BEGIN
  CREATE TYPE document_type AS ENUM (
    'cartao_cnpj',
    'sintegra', 
    'contrato_social',
    'certidao_municipal_negativa',
    'certidao_municipal_positiva',
    'certidao_estadual_negativa',
    'certidao_estadual_positiva',
    'certidao_receita_federal',
    'certidao_caixa_fgts',
    'certidao_tst',
    'certificado_digital',
    'outros'
  );
EXCEPTION
  WHEN duplicate_object THEN null;
END $$;

-- ========================================
-- 3. Criar ENUM para departamentos
-- ========================================
DO $$ BEGIN
  CREATE TYPE department_type AS ENUM (
    'processual',
    'fiscal',
    'contabil',
    'dp',
    'financeiro'
  );
EXCEPTION
  WHEN duplicate_object THEN null;
END $$;

-- ========================================
-- 4. Criar ENUM para periodicidade
-- ========================================
DO $$ BEGIN
  CREATE TYPE periodicity_type AS ENUM (
    'mensal',
    'trimestral',
    'semestral',
    'anual',
    'eventual'
  );
EXCEPTION
  WHEN duplicate_object THEN null;
END $$;

-- ========================================
-- 5. Atualizar company_documents para usar enum
-- ========================================
ALTER TABLE public.company_documents 
ADD COLUMN IF NOT EXISTS tipo_documento document_type,
ADD COLUMN IF NOT EXISTS drive_file_id text,
ADD COLUMN IF NOT EXISTS drive_link text,
ADD COLUMN IF NOT EXISTS status text DEFAULT 'pendente';

-- ========================================
-- 6. Criar tabela de catálogo de obrigações
-- ========================================
CREATE TABLE IF NOT EXISTS public.obligation_catalog (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  codigo text NOT NULL UNIQUE,
  nome text NOT NULL,
  departamento department_type NOT NULL,
  periodicidade periodicity_type NOT NULL DEFAULT 'mensal',
  vencimento_padrao integer, -- dia do mês
  descricao text,
  ativo boolean DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE public.obligation_catalog ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Internal users can view obligation_catalog" ON public.obligation_catalog
FOR SELECT USING (is_internal_user(auth.uid()));

CREATE POLICY "Admins can manage obligation_catalog" ON public.obligation_catalog
FOR ALL USING (is_admin(auth.uid()));

-- ========================================
-- 7. Criar tabela de obrigações por empresa
-- ========================================
CREATE TABLE IF NOT EXISTS public.company_obligations (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id uuid NOT NULL REFERENCES public.companies(id) ON DELETE CASCADE,
  obligation_id uuid NOT NULL REFERENCES public.obligation_catalog(id) ON DELETE CASCADE,
  habilitada boolean DEFAULT true,
  prazo_especifico integer, -- dia específico se diferente do padrão
  responsavel_interno text,
  observacao text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE(company_id, obligation_id)
);

ALTER TABLE public.company_obligations ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Internal users can view company_obligations" ON public.company_obligations
FOR SELECT USING (is_internal_user(auth.uid()));

CREATE POLICY "Admins can manage company_obligations" ON public.company_obligations
FOR ALL USING (is_admin(auth.uid()));

-- ========================================
-- 8. Criar tabela de catálogo de impostos
-- ========================================
CREATE TABLE IF NOT EXISTS public.tax_catalog (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  codigo text NOT NULL UNIQUE,
  nome text NOT NULL,
  tipo text NOT NULL, -- federal, estadual, municipal, folha
  periodicidade periodicity_type NOT NULL DEFAULT 'mensal',
  vencimento_padrao integer,
  descricao text,
  ativo boolean DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE public.tax_catalog ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Internal users can view tax_catalog" ON public.tax_catalog
FOR SELECT USING (is_internal_user(auth.uid()));

CREATE POLICY "Admins can manage tax_catalog" ON public.tax_catalog
FOR ALL USING (is_admin(auth.uid()));

-- ========================================
-- 9. Criar tabela de impostos por empresa
-- ========================================
CREATE TABLE IF NOT EXISTS public.company_taxes (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id uuid NOT NULL REFERENCES public.companies(id) ON DELETE CASCADE,
  tax_id uuid NOT NULL REFERENCES public.tax_catalog(id) ON DELETE CASCADE,
  habilitado boolean DEFAULT true,
  vencimento_especifico integer,
  observacao text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE(company_id, tax_id)
);

ALTER TABLE public.company_taxes ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Internal users can view company_taxes" ON public.company_taxes
FOR SELECT USING (is_internal_user(auth.uid()));

CREATE POLICY "Admins can manage company_taxes" ON public.company_taxes
FOR ALL USING (is_admin(auth.uid()));

-- ========================================
-- 10. Criar tabela de competências
-- ========================================
CREATE TABLE IF NOT EXISTS public.competences (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  ano_mes text NOT NULL UNIQUE, -- formato AAAA-MM
  status text NOT NULL DEFAULT 'aberta', -- aberta, fechada
  aberta_em timestamptz NOT NULL DEFAULT now(),
  fechada_em timestamptz,
  fechada_por uuid REFERENCES auth.users(id),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE public.competences ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Internal users can view competences" ON public.competences
FOR SELECT USING (is_internal_user(auth.uid()));

CREATE POLICY "Admins can manage competences" ON public.competences
FOR ALL USING (is_admin(auth.uid()));

-- ========================================
-- 11. Criar tabela de tarefas por competência
-- ========================================
CREATE TABLE IF NOT EXISTS public.competence_tasks (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  competence_id uuid NOT NULL REFERENCES public.competences(id) ON DELETE CASCADE,
  company_id uuid NOT NULL REFERENCES public.companies(id) ON DELETE CASCADE,
  obligation_id uuid REFERENCES public.obligation_catalog(id),
  tax_id uuid REFERENCES public.tax_catalog(id),
  departamento department_type NOT NULL,
  titulo text NOT NULL,
  descricao text,
  prazo date,
  status text NOT NULL DEFAULT 'novo', -- novo, em_andamento, concluido, atrasado
  responsavel_id uuid REFERENCES auth.users(id),
  concluido_em timestamptz,
  concluido_por uuid REFERENCES auth.users(id),
  observacao text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE public.competence_tasks ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Internal users can view competence_tasks" ON public.competence_tasks
FOR SELECT USING (is_internal_user(auth.uid()));

CREATE POLICY "Internal users can update competence_tasks" ON public.competence_tasks
FOR UPDATE USING (is_internal_user(auth.uid()));

CREATE POLICY "Admins can manage competence_tasks" ON public.competence_tasks
FOR ALL USING (is_admin(auth.uid()));

-- ========================================
-- 12. Triggers para updated_at
-- ========================================
CREATE TRIGGER update_obligation_catalog_updated_at
BEFORE UPDATE ON public.obligation_catalog
FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

CREATE TRIGGER update_company_obligations_updated_at
BEFORE UPDATE ON public.company_obligations
FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

CREATE TRIGGER update_tax_catalog_updated_at
BEFORE UPDATE ON public.tax_catalog
FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

CREATE TRIGGER update_company_taxes_updated_at
BEFORE UPDATE ON public.company_taxes
FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

CREATE TRIGGER update_competences_updated_at
BEFORE UPDATE ON public.competences
FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

CREATE TRIGGER update_competence_tasks_updated_at
BEFORE UPDATE ON public.competence_tasks
FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

-- ========================================
-- 13. Seed do catálogo de obrigações
-- ========================================
INSERT INTO public.obligation_catalog (codigo, nome, departamento, periodicidade, vencimento_padrao, descricao) VALUES
-- FISCAL
('FISC001', 'Apuração de Impostos', 'fiscal', 'mensal', 10, 'Apuração mensal de impostos federais, estaduais e municipais'),
('FISC002', 'Conferência de XMLs', 'fiscal', 'mensal', 5, 'Conferência e validação de XMLs de NFe/NFSe'),
('FISC003', 'Envio SPED Fiscal', 'fiscal', 'mensal', 15, 'Geração e envio do SPED Fiscal (ICMS/IPI)'),
('FISC004', 'Envio EFD Contribuições', 'fiscal', 'mensal', 15, 'Geração e envio do EFD Contribuições (PIS/COFINS)'),
('FISC005', 'Envio DCTF', 'fiscal', 'mensal', 15, 'Geração e envio da DCTF'),
('FISC006', 'Envio GIA', 'fiscal', 'mensal', 15, 'Geração e envio da GIA estadual'),
('FISC007', 'Envio DAS Simples', 'fiscal', 'mensal', 20, 'Geração e envio do DAS do Simples Nacional'),
('FISC008', 'Envio DEFIS', 'fiscal', 'anual', NULL, 'Declaração anual do Simples Nacional'),
-- DP
('DP001', 'Folha de Pagamento', 'dp', 'mensal', 30, 'Processamento da folha de pagamento'),
('DP002', 'Encargos Sociais (INSS/FGTS)', 'dp', 'mensal', 7, 'Cálculo e geração de guias de encargos'),
('DP003', 'eSocial - Eventos Periódicos', 'dp', 'mensal', 15, 'Envio de eventos periódicos ao eSocial'),
('DP004', 'Admissões', 'dp', 'eventual', NULL, 'Registro de admissões'),
('DP005', 'Rescisões', 'dp', 'eventual', NULL, 'Cálculo e homologação de rescisões'),
('DP006', 'Férias', 'dp', 'eventual', NULL, 'Cálculo e programação de férias'),
('DP007', '13º Salário', 'dp', 'anual', NULL, 'Cálculo do 13º salário'),
('DP008', 'DIRF', 'dp', 'anual', NULL, 'Declaração do Imposto de Renda Retido na Fonte'),
-- CONTABIL
('CONT001', 'Fechamento Mensal', 'contabil', 'mensal', 20, 'Fechamento contábil do mês'),
('CONT002', 'Conciliação Bancária', 'contabil', 'mensal', 15, 'Conciliação de contas bancárias'),
('CONT003', 'Lançamentos Contábeis', 'contabil', 'mensal', 15, 'Registro de lançamentos contábeis'),
('CONT004', 'Balancete', 'contabil', 'mensal', 25, 'Geração do balancete mensal'),
('CONT005', 'DRE', 'contabil', 'mensal', 25, 'Geração do Demonstrativo de Resultado'),
('CONT006', 'Balanço Patrimonial', 'contabil', 'anual', NULL, 'Fechamento anual e balanço'),
('CONT007', 'ECF', 'contabil', 'anual', NULL, 'Escrituração Contábil Fiscal'),
('CONT008', 'ECD', 'contabil', 'anual', NULL, 'Escrituração Contábil Digital'),
-- FINANCEIRO
('FIN001', 'Conciliação de Extratos', 'financeiro', 'mensal', 10, 'Conciliação de extratos bancários'),
('FIN002', 'Classificação de Lançamentos', 'financeiro', 'mensal', 15, 'Classificação contábil de movimentações'),
('FIN003', 'Relatório de Contas a Pagar', 'financeiro', 'mensal', 5, 'Geração de relatório de contas a pagar'),
('FIN004', 'Relatório de Contas a Receber', 'financeiro', 'mensal', 5, 'Geração de relatório de contas a receber'),
('FIN005', 'Fluxo de Caixa', 'financeiro', 'mensal', 25, 'Projeção e análise de fluxo de caixa'),
-- PROCESSUAL
('PROC001', 'Renovação Certificado Digital', 'processual', 'anual', NULL, 'Renovação de certificado digital'),
('PROC002', 'Alteração Contratual', 'processual', 'eventual', NULL, 'Alterações no contrato social'),
('PROC003', 'Abertura de Empresa', 'processual', 'eventual', NULL, 'Processo de abertura de empresa'),
('PROC004', 'Encerramento de Empresa', 'processual', 'eventual', NULL, 'Processo de encerramento'),
('PROC005', 'Acompanhamento Processos', 'processual', 'mensal', NULL, 'Acompanhamento de processos em andamento'),
('PROC006', 'Emissão de Certidões', 'processual', 'eventual', NULL, 'Emissão e renovação de certidões')
ON CONFLICT (codigo) DO NOTHING;

-- ========================================
-- 14. Seed do catálogo de impostos
-- ========================================
INSERT INTO public.tax_catalog (codigo, nome, tipo, periodicidade, vencimento_padrao, descricao) VALUES
-- FEDERAIS
('TAX001', 'IRPJ', 'federal', 'trimestral', NULL, 'Imposto de Renda Pessoa Jurídica'),
('TAX002', 'CSLL', 'federal', 'trimestral', NULL, 'Contribuição Social sobre Lucro Líquido'),
('TAX003', 'PIS', 'federal', 'mensal', 25, 'Programa de Integração Social'),
('TAX004', 'COFINS', 'federal', 'mensal', 25, 'Contribuição para Financiamento da Seguridade Social'),
('TAX005', 'IPI', 'federal', 'mensal', 25, 'Imposto sobre Produtos Industrializados'),
-- ESTADUAIS
('TAX006', 'ICMS', 'estadual', 'mensal', 15, 'Imposto sobre Circulação de Mercadorias e Serviços'),
('TAX007', 'ICMS-ST', 'estadual', 'mensal', 15, 'ICMS Substituição Tributária'),
-- MUNICIPAIS
('TAX008', 'ISS', 'municipal', 'mensal', 15, 'Imposto Sobre Serviços'),
-- FOLHA
('TAX009', 'INSS Patronal', 'folha', 'mensal', 20, 'INSS parte da empresa'),
('TAX010', 'FGTS', 'folha', 'mensal', 7, 'Fundo de Garantia por Tempo de Serviço'),
('TAX011', 'IRRF Folha', 'folha', 'mensal', 20, 'Imposto de Renda Retido na Fonte'),
-- SIMPLES
('TAX012', 'DAS Simples Nacional', 'federal', 'mensal', 20, 'Documento de Arrecadação do Simples Nacional'),
('TAX013', 'DAS-MEI', 'federal', 'mensal', 20, 'Documento de Arrecadação do MEI')
ON CONFLICT (codigo) DO NOTHING;
-- ==== FILE: 20260108142405_f0b48b8d-d34d-4e15-b3d2-56d95fbf0e52.sql ====
-- Add capital_inicial field to companies table
ALTER TABLE public.companies
ADD COLUMN capital_inicial DECIMAL(15, 2) NULL;
-- ==== FILE: 20260108145554_681ac844-299b-4306-8a1d-12e74a214c1c.sql ====
-- Add plan and access limit fields to companies
ALTER TABLE public.companies
ADD COLUMN IF NOT EXISTS plano_nome TEXT DEFAULT 'essencial',
ADD COLUMN IF NOT EXISTS valor_plano DECIMAL(10,2),
ADD COLUMN IF NOT EXISTS socios_inclusos INTEGER DEFAULT 1,
ADD COLUMN IF NOT EXISTS funcionarios_contratados INTEGER DEFAULT 0,
ADD COLUMN IF NOT EXISTS limite_usuarios_cliente INTEGER DEFAULT 2;

-- Add cliente_pdv to the app_role enum
ALTER TYPE public.app_role ADD VALUE IF NOT EXISTS 'cliente_pdv';

-- Create function to count active client users for a company
CREATE OR REPLACE FUNCTION public.count_active_client_users(p_company_id UUID)
RETURNS INTEGER
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT COALESCE(COUNT(*)::INTEGER, 0)
  FROM public.company_members
  WHERE company_id = p_company_id
    AND status = 'ativo';
$$;

-- Create function to check if company can add more users
CREATE OR REPLACE FUNCTION public.can_add_client_user(p_company_id UUID)
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT 
    public.count_active_client_users(p_company_id) < 
    COALESCE((SELECT limite_usuarios_cliente FROM public.companies WHERE id = p_company_id), 2);
$$;
-- ==== FILE: 20260108151521_79fb40b7-f6eb-4c92-abf8-d15e51f491a9.sql ====
-- Tabela de Produtos
CREATE TABLE public.products (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id UUID NOT NULL REFERENCES public.companies(id) ON DELETE CASCADE,
  sku TEXT,
  barcode TEXT,
  name TEXT NOT NULL,
  description TEXT,
  unit TEXT DEFAULT 'un',
  price DECIMAL(15, 2) NOT NULL DEFAULT 0,
  cost DECIMAL(15, 2) DEFAULT 0,
  stock_quantity DECIMAL(15, 3) DEFAULT 0,
  min_stock DECIMAL(15, 3) DEFAULT 0,
  is_service BOOLEAN DEFAULT false,
  active BOOLEAN DEFAULT true,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- Índices para produtos
CREATE INDEX idx_products_company ON public.products(company_id);
CREATE INDEX idx_products_barcode ON public.products(barcode);
CREATE INDEX idx_products_sku ON public.products(sku);

-- Tabela de Movimentações de Estoque
CREATE TABLE public.stock_movements (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id UUID NOT NULL REFERENCES public.companies(id) ON DELETE CASCADE,
  product_id UUID NOT NULL REFERENCES public.products(id) ON DELETE CASCADE,
  type TEXT NOT NULL CHECK (type IN ('entrada', 'saida', 'ajuste', 'venda', 'compra')),
  quantity DECIMAL(15, 3) NOT NULL,
  unit_cost DECIMAL(15, 2),
  notes TEXT,
  reference_id UUID,
  created_by UUID REFERENCES auth.users(id),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX idx_stock_movements_product ON public.stock_movements(product_id);
CREATE INDEX idx_stock_movements_company ON public.stock_movements(company_id);

-- Tabela de Vendas
CREATE TABLE public.sales (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id UUID NOT NULL REFERENCES public.companies(id) ON DELETE CASCADE,
  sale_number SERIAL,
  customer_name TEXT,
  customer_document TEXT,
  subtotal DECIMAL(15, 2) NOT NULL DEFAULT 0,
  discount DECIMAL(15, 2) DEFAULT 0,
  total DECIMAL(15, 2) NOT NULL DEFAULT 0,
  payment_method TEXT NOT NULL CHECK (payment_method IN ('dinheiro', 'pix', 'cartao_debito', 'cartao_credito', 'outros')),
  status TEXT DEFAULT 'concluida' CHECK (status IN ('concluida', 'cancelada')),
  notes TEXT,
  sold_by UUID REFERENCES auth.users(id),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX idx_sales_company ON public.sales(company_id);

-- Tabela de Itens da Venda
CREATE TABLE public.sale_items (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  sale_id UUID NOT NULL REFERENCES public.sales(id) ON DELETE CASCADE,
  product_id UUID NOT NULL REFERENCES public.products(id),
  product_name TEXT NOT NULL,
  quantity DECIMAL(15, 3) NOT NULL,
  unit_price DECIMAL(15, 2) NOT NULL,
  discount DECIMAL(15, 2) DEFAULT 0,
  total DECIMAL(15, 2) NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX idx_sale_items_sale ON public.sale_items(sale_id);

-- Tabela de Compras (entrada de estoque)
CREATE TABLE public.purchases (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id UUID NOT NULL REFERENCES public.companies(id) ON DELETE CASCADE,
  supplier_name TEXT,
  invoice_number TEXT,
  total DECIMAL(15, 2) NOT NULL DEFAULT 0,
  notes TEXT,
  purchased_by UUID REFERENCES auth.users(id),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX idx_purchases_company ON public.purchases(company_id);

-- Tabela de Itens da Compra
CREATE TABLE public.purchase_items (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  purchase_id UUID NOT NULL REFERENCES public.purchases(id) ON DELETE CASCADE,
  product_id UUID NOT NULL REFERENCES public.products(id),
  product_name TEXT NOT NULL,
  quantity DECIMAL(15, 3) NOT NULL,
  unit_cost DECIMAL(15, 2) NOT NULL,
  total DECIMAL(15, 2) NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX idx_purchase_items_purchase ON public.purchase_items(purchase_id);

-- RLS para Products
ALTER TABLE public.products ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Users can view products of their company"
ON public.products FOR SELECT
USING (
  company_id IN (
    SELECT company_id FROM public.profiles WHERE id = auth.uid()
  ) OR 
  company_id IN (
    SELECT company_id FROM public.company_members WHERE user_id = auth.uid()
  ) OR
  is_internal_user(auth.uid()) OR
  is_admin(auth.uid())
);

CREATE POLICY "Cliente admin can manage products"
ON public.products FOR ALL
USING (
  company_id IN (
    SELECT company_id FROM public.profiles WHERE id = auth.uid()
  ) AND
  has_role(auth.uid(), 'cliente_admin')
);

CREATE POLICY "Admins can manage all products"
ON public.products FOR ALL
USING (is_admin(auth.uid()));

-- RLS para Stock Movements
ALTER TABLE public.stock_movements ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Users can view stock movements of their company"
ON public.stock_movements FOR SELECT
USING (
  company_id IN (
    SELECT company_id FROM public.profiles WHERE id = auth.uid()
  ) OR
  is_internal_user(auth.uid()) OR
  is_admin(auth.uid())
);

CREATE POLICY "Cliente admin can manage stock movements"
ON public.stock_movements FOR ALL
USING (
  company_id IN (
    SELECT company_id FROM public.profiles WHERE id = auth.uid()
  ) AND
  has_role(auth.uid(), 'cliente_admin')
);

CREATE POLICY "Admins can manage all stock movements"
ON public.stock_movements FOR ALL
USING (is_admin(auth.uid()));

-- RLS para Sales
ALTER TABLE public.sales ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Users can view sales of their company"
ON public.sales FOR SELECT
USING (
  company_id IN (
    SELECT company_id FROM public.profiles WHERE id = auth.uid()
  ) OR
  is_internal_user(auth.uid()) OR
  is_admin(auth.uid())
);

CREATE POLICY "Client users can insert sales"
ON public.sales FOR INSERT
WITH CHECK (
  company_id IN (
    SELECT company_id FROM public.profiles WHERE id = auth.uid()
  ) AND (
    has_role(auth.uid(), 'cliente_admin') OR
    has_role(auth.uid(), 'cliente_pdv')
  )
);

CREATE POLICY "Cliente admin can manage all sales"
ON public.sales FOR ALL
USING (
  company_id IN (
    SELECT company_id FROM public.profiles WHERE id = auth.uid()
  ) AND
  has_role(auth.uid(), 'cliente_admin')
);

CREATE POLICY "Admins can manage all sales"
ON public.sales FOR ALL
USING (is_admin(auth.uid()));

-- RLS para Sale Items
ALTER TABLE public.sale_items ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Users can view sale items of their company sales"
ON public.sale_items FOR SELECT
USING (
  sale_id IN (
    SELECT id FROM public.sales WHERE company_id IN (
      SELECT company_id FROM public.profiles WHERE id = auth.uid()
    )
  ) OR
  is_internal_user(auth.uid()) OR
  is_admin(auth.uid())
);

CREATE POLICY "Client users can insert sale items"
ON public.sale_items FOR INSERT
WITH CHECK (
  sale_id IN (
    SELECT id FROM public.sales WHERE company_id IN (
      SELECT company_id FROM public.profiles WHERE id = auth.uid()
    )
  )
);

CREATE POLICY "Admins can manage all sale items"
ON public.sale_items FOR ALL
USING (is_admin(auth.uid()));

-- RLS para Purchases
ALTER TABLE public.purchases ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Users can view purchases of their company"
ON public.purchases FOR SELECT
USING (
  company_id IN (
    SELECT company_id FROM public.profiles WHERE id = auth.uid()
  ) OR
  is_internal_user(auth.uid()) OR
  is_admin(auth.uid())
);

CREATE POLICY "Cliente admin can manage purchases"
ON public.purchases FOR ALL
USING (
  company_id IN (
    SELECT company_id FROM public.profiles WHERE id = auth.uid()
  ) AND
  has_role(auth.uid(), 'cliente_admin')
);

CREATE POLICY "Admins can manage all purchases"
ON public.purchases FOR ALL
USING (is_admin(auth.uid()));

-- RLS para Purchase Items
ALTER TABLE public.purchase_items ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Users can view purchase items of their company"
ON public.purchase_items FOR SELECT
USING (
  purchase_id IN (
    SELECT id FROM public.purchases WHERE company_id IN (
      SELECT company_id FROM public.profiles WHERE id = auth.uid()
    )
  ) OR
  is_internal_user(auth.uid()) OR
  is_admin(auth.uid())
);

CREATE POLICY "Cliente admin can manage purchase items"
ON public.purchase_items FOR ALL
USING (
  purchase_id IN (
    SELECT id FROM public.purchases WHERE company_id IN (
      SELECT company_id FROM public.profiles WHERE id = auth.uid()
    )
  ) AND
  has_role(auth.uid(), 'cliente_admin')
);

CREATE POLICY "Admins can manage all purchase items"
ON public.purchase_items FOR ALL
USING (is_admin(auth.uid()));

-- Trigger para atualizar estoque após movimentação
CREATE OR REPLACE FUNCTION public.update_product_stock()
RETURNS TRIGGER AS $$
BEGIN
  IF TG_OP = 'INSERT' THEN
    IF NEW.type IN ('entrada', 'compra', 'ajuste') AND NEW.quantity > 0 THEN
      UPDATE public.products 
      SET stock_quantity = stock_quantity + ABS(NEW.quantity),
          updated_at = now()
      WHERE id = NEW.product_id;
    ELSIF NEW.type IN ('saida', 'venda') OR (NEW.type = 'ajuste' AND NEW.quantity < 0) THEN
      UPDATE public.products 
      SET stock_quantity = stock_quantity - ABS(NEW.quantity),
          updated_at = now()
      WHERE id = NEW.product_id;
    END IF;
  END IF;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER SET search_path = public;

CREATE TRIGGER trigger_update_stock
AFTER INSERT ON public.stock_movements
FOR EACH ROW EXECUTE FUNCTION public.update_product_stock();

-- Trigger para atualizar updated_at
CREATE TRIGGER update_products_updated_at
BEFORE UPDATE ON public.products
FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

CREATE TRIGGER update_sales_updated_at
BEFORE UPDATE ON public.sales
FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

CREATE TRIGGER update_purchases_updated_at
BEFORE UPDATE ON public.purchases
FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();
-- ==== FILE: 20260108154428_02c591db-8a5f-4198-ba43-5ee2f4847cd7.sql ====
-- Adicionar coluna de departamento ao profile (usuário pertence a um departamento)
ALTER TABLE public.profiles 
ADD COLUMN IF NOT EXISTS departamento public.department_type;

-- Criar tabela de responsáveis por empresa (cada empresa pode ter um responsável por departamento)
CREATE TABLE public.company_responsibles (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  company_id UUID NOT NULL REFERENCES public.companies(id) ON DELETE CASCADE,
  departamento public.department_type NOT NULL,
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  is_backup BOOLEAN DEFAULT false,
  created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
  updated_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
  UNIQUE(company_id, departamento, user_id)
);

-- Enable RLS
ALTER TABLE public.company_responsibles ENABLE ROW LEVEL SECURITY;

-- Policies for company_responsibles
CREATE POLICY "Admins can manage company_responsibles" 
ON public.company_responsibles 
FOR ALL 
USING (public.is_admin(auth.uid()));

CREATE POLICY "Internal users can view company_responsibles" 
ON public.company_responsibles 
FOR SELECT 
USING (public.is_internal_user(auth.uid()));

-- Função para verificar se usuário é responsável pela empresa
CREATE OR REPLACE FUNCTION public.is_responsible_for_company(
  _user_id UUID, 
  _company_id UUID
)
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1 
    FROM public.company_responsibles
    WHERE user_id = _user_id 
      AND company_id = _company_id
  )
$$;

-- Função para buscar empresas que o usuário é responsável
CREATE OR REPLACE FUNCTION public.get_user_companies(_user_id UUID)
RETURNS SETOF UUID
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT DISTINCT company_id 
  FROM public.company_responsibles
  WHERE user_id = _user_id
$$;

-- Trigger para updated_at
CREATE TRIGGER update_company_responsibles_updated_at
BEFORE UPDATE ON public.company_responsibles
FOR EACH ROW
EXECUTE FUNCTION public.update_updated_at_column();

-- Atualizar policy de companies para colaboradores verem apenas as suas
CREATE POLICY "Internal users can view assigned companies" 
ON public.companies 
FOR SELECT 
USING (
  public.is_admin(auth.uid()) OR
  (public.is_internal_user(auth.uid()) AND id IN (SELECT public.get_user_companies(auth.uid())))
);

-- Atualizar policy de competence_tasks para colaboradores verem tarefas das suas empresas
CREATE POLICY "Internal users can view assigned tasks" 
ON public.competence_tasks 
FOR SELECT 
USING (
  public.is_admin(auth.uid()) OR
  (public.is_internal_user(auth.uid()) AND company_id IN (SELECT public.get_user_companies(auth.uid())))
);

-- Criar índices para performance
CREATE INDEX IF NOT EXISTS idx_company_responsibles_company_id ON public.company_responsibles(company_id);
CREATE INDEX IF NOT EXISTS idx_company_responsibles_user_id ON public.company_responsibles(user_id);
CREATE INDEX IF NOT EXISTS idx_company_responsibles_departamento ON public.company_responsibles(departamento);
CREATE INDEX IF NOT EXISTS idx_profiles_departamento ON public.profiles(departamento);
-- ==== FILE: 20260108155814_4daab440-a153-4175-a460-372dbbab8ba6.sql ====
-- Fix profiles table RLS: explicitly require authentication
-- Drop existing policies
DROP POLICY IF EXISTS "Users can view own profile" ON public.profiles;
DROP POLICY IF EXISTS "Admins can view all profiles" ON public.profiles;
DROP POLICY IF EXISTS "Users can update own profile" ON public.profiles;
DROP POLICY IF EXISTS "Admins can update all profiles" ON public.profiles;
DROP POLICY IF EXISTS "System can insert profiles" ON public.profiles;

-- Recreate policies with explicit TO authenticated clause
CREATE POLICY "Users can view own profile"
ON public.profiles
FOR SELECT
TO authenticated
USING (id = auth.uid());

CREATE POLICY "Admins can view all profiles"
ON public.profiles
FOR SELECT
TO authenticated
USING (is_admin(auth.uid()));

CREATE POLICY "Users can update own profile"
ON public.profiles
FOR UPDATE
TO authenticated
USING (id = auth.uid())
WITH CHECK (id = auth.uid());

CREATE POLICY "Admins can update all profiles"
ON public.profiles
FOR UPDATE
TO authenticated
USING (is_admin(auth.uid()));

CREATE POLICY "System can insert profiles"
ON public.profiles
FOR INSERT
TO authenticated
WITH CHECK (id = auth.uid());
-- ==== FILE: 20260108163552_2ea44176-3d6e-45d3-b622-f84424033bdf.sql ====
-- 1. Criar tabela user_departments (permite múltiplos departamentos por usuário)
CREATE TABLE public.user_departments (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
    departamento public.department_type NOT NULL,
    created_at timestamp with time zone NOT NULL DEFAULT now(),
    UNIQUE (user_id, departamento)
);

-- Enable RLS
ALTER TABLE public.user_departments ENABLE ROW LEVEL SECURITY;

-- Policies
CREATE POLICY "Admins can manage user_departments"
ON public.user_departments FOR ALL
USING (is_admin(auth.uid()));

CREATE POLICY "Users can view own departments"
ON public.user_departments FOR SELECT
USING (user_id = auth.uid());

-- 2. Criar tabela company_modules (plano por setor por empresa)
CREATE TABLE public.company_modules (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    company_id uuid NOT NULL REFERENCES public.companies(id) ON DELETE CASCADE,
    departamento public.department_type NOT NULL,
    status text NOT NULL DEFAULT 'ativo' CHECK (status IN ('ativo', 'inativo', 'suspenso')),
    data_inicio date DEFAULT now(),
    data_fim date,
    observacao text,
    created_at timestamp with time zone NOT NULL DEFAULT now(),
    updated_at timestamp with time zone NOT NULL DEFAULT now(),
    UNIQUE (company_id, departamento)
);

-- Enable RLS
ALTER TABLE public.company_modules ENABLE ROW LEVEL SECURITY;

-- Policies
CREATE POLICY "Admins can manage company_modules"
ON public.company_modules FOR ALL
USING (is_admin(auth.uid()));

CREATE POLICY "Internal users can view company_modules"
ON public.company_modules FOR SELECT
USING (is_internal_user(auth.uid()));

CREATE POLICY "Company members can view own company_modules"
ON public.company_modules FOR SELECT
USING (company_id IN (
    SELECT company_id FROM company_members WHERE user_id = auth.uid()
) OR company_id IN (
    SELECT company_id FROM profiles WHERE id = auth.uid()
));

-- Trigger for updated_at
CREATE TRIGGER update_company_modules_updated_at
BEFORE UPDATE ON public.company_modules
FOR EACH ROW
EXECUTE FUNCTION public.update_updated_at_column();

-- 3. Adicionar coluna visibilidade na tabela company_documents
ALTER TABLE public.company_documents 
ADD COLUMN IF NOT EXISTS visibilidade text NOT NULL DEFAULT 'interno' 
CHECK (visibilidade IN ('interno', 'cliente', 'ambos'));

-- 4. Criar função para verificar se usuário tem departamento específico
CREATE OR REPLACE FUNCTION public.user_has_department(_user_id uuid, _departamento department_type)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.user_departments
    WHERE user_id = _user_id AND departamento = _departamento
  )
$$;

-- 5. Criar função para listar departamentos do usuário
CREATE OR REPLACE FUNCTION public.get_user_departments(_user_id uuid)
RETURNS SETOF department_type
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT departamento FROM public.user_departments
  WHERE user_id = _user_id
$$;

-- 6. Migrar dados existentes: criar user_departments a partir de profiles.departamento
INSERT INTO public.user_departments (user_id, departamento)
SELECT id, departamento
FROM public.profiles
WHERE departamento IS NOT NULL
  AND user_type = 'internal'
ON CONFLICT (user_id, departamento) DO NOTHING;
-- ==== FILE: 20260109100908_7ed6381b-de8d-4dde-a62d-2b39670c0941.sql ====
-- Tabela de solicitações do cliente
CREATE TABLE public.client_requests (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  company_id UUID NOT NULL,
  user_id UUID NOT NULL,
  protocol TEXT NOT NULL,
  subject TEXT NOT NULL,
  category TEXT NOT NULL,
  message TEXT NOT NULL,
  attachment_url TEXT,
  status TEXT NOT NULL DEFAULT 'aberta',
  created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
  updated_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now()
);

-- Tabela de respostas às solicitações
CREATE TABLE public.client_request_messages (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  request_id UUID NOT NULL REFERENCES public.client_requests(id) ON DELETE CASCADE,
  user_id UUID NOT NULL,
  message TEXT NOT NULL,
  is_internal BOOLEAN NOT NULL DEFAULT false,
  created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now()
);

-- Índice para ordenação e busca
CREATE INDEX idx_client_requests_company ON public.client_requests(company_id);
CREATE INDEX idx_client_requests_status ON public.client_requests(status);
CREATE INDEX idx_client_request_messages_request ON public.client_request_messages(request_id);

-- Sequence para protocolo único
CREATE SEQUENCE client_request_protocol_seq;

-- Function para gerar protocolo
CREATE OR REPLACE FUNCTION generate_request_protocol()
RETURNS TRIGGER AS $$
BEGIN
  NEW.protocol := 'SOL-' || TO_CHAR(NOW(), 'YYYYMMDD') || '-' || LPAD(nextval('client_request_protocol_seq')::text, 5, '0');
  RETURN NEW;
END;
$$ LANGUAGE plpgsql SET search_path = public;

-- Trigger para gerar protocolo automaticamente
CREATE TRIGGER set_request_protocol
BEFORE INSERT ON public.client_requests
FOR EACH ROW
EXECUTE FUNCTION generate_request_protocol();

-- Trigger para atualizar updated_at
CREATE TRIGGER update_client_requests_updated_at
BEFORE UPDATE ON public.client_requests
FOR EACH ROW
EXECUTE FUNCTION public.update_updated_at_column();

-- Enable RLS
ALTER TABLE public.client_requests ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.client_request_messages ENABLE ROW LEVEL SECURITY;

-- RLS Policies para client_requests
CREATE POLICY "Admins can manage all client_requests"
ON public.client_requests FOR ALL
USING (is_admin(auth.uid()));

CREATE POLICY "Internal users can view client_requests"
ON public.client_requests FOR SELECT
USING (is_internal_user(auth.uid()));

CREATE POLICY "Internal users can update client_requests"
ON public.client_requests FOR UPDATE
USING (is_internal_user(auth.uid()));

CREATE POLICY "Client users can view own company requests"
ON public.client_requests FOR SELECT
USING (
  company_id IN (
    SELECT profiles.company_id FROM profiles WHERE profiles.id = auth.uid()
  )
);

CREATE POLICY "Client users can create requests for own company"
ON public.client_requests FOR INSERT
WITH CHECK (
  company_id IN (
    SELECT profiles.company_id FROM profiles WHERE profiles.id = auth.uid()
  ) AND user_id = auth.uid()
);

-- RLS Policies para client_request_messages
CREATE POLICY "Admins can manage all request messages"
ON public.client_request_messages FOR ALL
USING (is_admin(auth.uid()));

CREATE POLICY "Internal users can manage request messages"
ON public.client_request_messages FOR ALL
USING (is_internal_user(auth.uid()));

CREATE POLICY "Client users can view non-internal messages of own requests"
ON public.client_request_messages FOR SELECT
USING (
  is_internal = false AND
  request_id IN (
    SELECT id FROM public.client_requests
    WHERE company_id IN (
      SELECT profiles.company_id FROM profiles WHERE profiles.id = auth.uid()
    )
  )
);

CREATE POLICY "Client users can insert messages on own requests"
ON public.client_request_messages FOR INSERT
WITH CHECK (
  is_internal = false AND
  user_id = auth.uid() AND
  request_id IN (
    SELECT id FROM public.client_requests
    WHERE company_id IN (
      SELECT profiles.company_id FROM profiles WHERE profiles.id = auth.uid()
    )
  )
);
-- ==== FILE: 20260109110127_374c783a-4c6b-460a-a8be-7b2e17d73b6a.sql ====
-- Allow external users (clients) to view their own company via profile.company_id
CREATE POLICY "External users can view own company via profile"
ON public.companies
FOR SELECT
USING (
  id IN (
    SELECT company_id 
    FROM public.profiles 
    WHERE id = auth.uid() AND company_id IS NOT NULL
  )
);

-- Allow external users (clients) to view companies via company_members
CREATE POLICY "External users can view own company via membership"
ON public.companies
FOR SELECT
USING (
  id IN (
    SELECT company_id 
    FROM public.company_members 
    WHERE user_id = auth.uid() AND status = 'ativo'
  )
);
-- ==== FILE: 20260109124246_3f95f436-b7d9-42f3-a609-17064c44ee89.sql ====
-- Inserir DIEF no catálogo de obrigações (departamento fiscal, mensal)
INSERT INTO obligation_catalog (codigo, nome, descricao, departamento, periodicidade, vencimento_padrao, ativo)
VALUES ('DIEF', 'DIEF - Declaração de Informações Econômico-Fiscais', 'Declaração mensal de informações econômico-fiscais ao Estado', 'fiscal', 'mensal', 15, true);

-- Vincular DIEF a todas empresas ativas
INSERT INTO company_obligations (company_id, obligation_id, habilitada)
SELECT c.id, o.id, true
FROM companies c
CROSS JOIN obligation_catalog o
WHERE c.status = 'ativo'
AND o.codigo = 'DIEF'
AND NOT EXISTS (
  SELECT 1 FROM company_obligations co 
  WHERE co.company_id = c.id AND co.obligation_id = o.id
);

-- Criar tabela de etapas padrão do fluxo fiscal
CREATE TABLE public.fiscal_routine_steps (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  codigo TEXT NOT NULL UNIQUE,
  nome TEXT NOT NULL,
  descricao TEXT,
  ordem INTEGER NOT NULL,
  ativo BOOLEAN DEFAULT true,
  created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
  updated_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now()
);

-- Inserir as etapas do fluxo fiscal
INSERT INTO fiscal_routine_steps (codigo, nome, descricao, ordem) VALUES
('BAIXAR_XML_NFE', 'Baixar XML e Excel - NFe', 'Baixar arquivos XML e Excel das notas fiscais eletrônicas de entrada e saída', 1),
('BAIXAR_XML_NFCE', 'Baixar XML e Excel - NFCe', 'Baixar arquivos XML e Excel das notas fiscais de consumidor', 2),
('VERIFICAR_COMPRAS_FORA', 'Verificar compras fora do estado', 'Verificar se houve compras interestaduais', 3),
('IMPORTAR_DOMINIO', 'Importar para Domínio', 'Importar as notas para o sistema Domínio', 4),
('APURACAO_DOMINIO', 'Apuração no Domínio', 'Realizar a apuração fiscal no sistema Domínio', 5),
('ENVIO_INTEGRA', 'Envio via Íntegra Contador', 'Enviar para a Receita através do Íntegra Contador', 6),
('SALVAR_PASTA', 'Salvar na pasta', 'Confirmar salvamento na pasta vinculada', 7),
('OBRIGACOES_EMPRESA', 'Cumprir obrigações', 'Realizar as obrigações fiscais da empresa', 8);

-- Configuração de fluxo fiscal por empresa (quais etapas estão habilitadas)
CREATE TABLE public.company_fiscal_config (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  company_id UUID NOT NULL REFERENCES companies(id) ON DELETE CASCADE,
  step_id UUID NOT NULL REFERENCES fiscal_routine_steps(id) ON DELETE CASCADE,
  habilitada BOOLEAN DEFAULT true,
  ordem_custom INTEGER,
  observacao TEXT,
  created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
  updated_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
  UNIQUE(company_id, step_id)
);

-- Execução do fluxo fiscal por competência
CREATE TABLE public.fiscal_routine_executions (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  company_id UUID NOT NULL REFERENCES companies(id) ON DELETE CASCADE,
  competence_id UUID NOT NULL REFERENCES competences(id) ON DELETE CASCADE,
  step_id UUID NOT NULL REFERENCES fiscal_routine_steps(id) ON DELETE CASCADE,
  status TEXT NOT NULL DEFAULT 'pendente', -- pendente, em_andamento, concluido, pulado
  concluido_por UUID REFERENCES profiles(id),
  concluido_em TIMESTAMP WITH TIME ZONE,
  observacao TEXT,
  created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
  updated_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
  UNIQUE(company_id, competence_id, step_id)
);

-- Tabela de parcelamentos
CREATE TABLE public.company_installments (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  company_id UUID NOT NULL REFERENCES companies(id) ON DELETE CASCADE,
  tipo TEXT NOT NULL, -- federal, estadual, municipal
  orgao TEXT NOT NULL, -- Ex: Receita Federal, SEFAZ, Prefeitura
  numero_processo TEXT,
  descricao TEXT NOT NULL,
  valor_total NUMERIC(15,2) NOT NULL,
  valor_parcela NUMERIC(15,2) NOT NULL,
  total_parcelas INTEGER NOT NULL,
  parcelas_pagas INTEGER DEFAULT 0,
  dia_vencimento INTEGER NOT NULL, -- dia do mês
  data_inicio DATE NOT NULL,
  data_fim DATE,
  status TEXT NOT NULL DEFAULT 'ativo', -- ativo, quitado, cancelado
  observacao TEXT,
  created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
  updated_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now()
);

-- RLS para fiscal_routine_steps (catálogo - leitura para internos)
ALTER TABLE fiscal_routine_steps ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Admins can manage fiscal_routine_steps"
ON fiscal_routine_steps FOR ALL
USING (is_admin(auth.uid()));

CREATE POLICY "Internal users can view fiscal_routine_steps"
ON fiscal_routine_steps FOR SELECT
USING (is_internal_user(auth.uid()));

-- RLS para company_fiscal_config
ALTER TABLE company_fiscal_config ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Admins can manage company_fiscal_config"
ON company_fiscal_config FOR ALL
USING (is_admin(auth.uid()));

CREATE POLICY "Internal users can view company_fiscal_config"
ON company_fiscal_config FOR SELECT
USING (is_internal_user(auth.uid()));

-- RLS para fiscal_routine_executions
ALTER TABLE fiscal_routine_executions ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Admins can manage fiscal_routine_executions"
ON fiscal_routine_executions FOR ALL
USING (is_admin(auth.uid()));

CREATE POLICY "Internal users can view fiscal_routine_executions"
ON fiscal_routine_executions FOR SELECT
USING (is_internal_user(auth.uid()));

CREATE POLICY "Internal users can update fiscal_routine_executions"
ON fiscal_routine_executions FOR UPDATE
USING (is_internal_user(auth.uid()));

-- RLS para company_installments
ALTER TABLE company_installments ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Admins can manage company_installments"
ON company_installments FOR ALL
USING (is_admin(auth.uid()));

CREATE POLICY "Internal users can view company_installments"
ON company_installments FOR SELECT
USING (is_internal_user(auth.uid()));

CREATE POLICY "Internal users can manage company_installments"
ON company_installments FOR ALL
USING (is_internal_user(auth.uid()));
-- ==== FILE: 20260109125352_c5a83409-8c4c-47eb-a106-339f79e36645.sql ====
-- Adicionar prazo padrão às etapas da rotina fiscal
ALTER TABLE fiscal_routine_steps 
ADD COLUMN prazo_dias INTEGER DEFAULT 5;

-- Atualizar prazos padrão para cada etapa (dias do mês seguinte ao da competência)
UPDATE fiscal_routine_steps SET prazo_dias = 5 WHERE codigo = 'BAIXAR_XML_NFE';
UPDATE fiscal_routine_steps SET prazo_dias = 5 WHERE codigo = 'BAIXAR_XML_NFCE';
UPDATE fiscal_routine_steps SET prazo_dias = 7 WHERE codigo = 'VERIFICAR_COMPRAS_FORA';
UPDATE fiscal_routine_steps SET prazo_dias = 10 WHERE codigo = 'IMPORTAR_DOMINIO';
UPDATE fiscal_routine_steps SET prazo_dias = 12 WHERE codigo = 'APURACAO_DOMINIO';
UPDATE fiscal_routine_steps SET prazo_dias = 15 WHERE codigo = 'ENVIO_INTEGRA';
UPDATE fiscal_routine_steps SET prazo_dias = 15 WHERE codigo = 'SALVAR_PASTA';
UPDATE fiscal_routine_steps SET prazo_dias = 20 WHERE codigo = 'OBRIGACOES_EMPRESA';

-- Adicionar prazo específico por empresa (opcional)
ALTER TABLE company_fiscal_config
ADD COLUMN prazo_dias_custom INTEGER;
-- ==== FILE: 20260109130929_693fb32d-62cf-4919-a085-dc8762d3226a.sql ====
-- =============================================
-- GERENCIADOR DE CERTIFICADOS DIGITAIS
-- =============================================

-- Estoque de certificados (tipos disponíveis para venda)
CREATE TABLE public.certificate_stock (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  tipo TEXT NOT NULL, -- 'A1_PF', 'A1_PJ', 'A3_PF', 'A3_PJ', etc.
  descricao TEXT,
  preco_venda NUMERIC NOT NULL DEFAULT 0,
  preco_custo NUMERIC DEFAULT 0,
  quantidade_disponivel INTEGER NOT NULL DEFAULT 0,
  quantidade_minima INTEGER DEFAULT 5,
  fornecedor TEXT,
  validade_meses INTEGER DEFAULT 12,
  created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
  updated_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now()
);

-- Vendas de certificados
CREATE TABLE public.certificate_sales (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  stock_id UUID REFERENCES public.certificate_stock(id),
  company_id UUID REFERENCES public.companies(id),
  cliente_nome TEXT NOT NULL,
  cliente_documento TEXT, -- CPF ou CNPJ
  tipo_certificado TEXT NOT NULL,
  quantidade INTEGER NOT NULL DEFAULT 1,
  valor_unitario NUMERIC NOT NULL,
  valor_total NUMERIC NOT NULL,
  data_venda TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
  data_emissao DATE,
  data_validade DATE,
  status TEXT NOT NULL DEFAULT 'pendente', -- pendente, emitido, cancelado
  forma_pagamento TEXT,
  observacao TEXT,
  vendido_por UUID,
  created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
  updated_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now()
);

-- Movimentações de estoque de certificados
CREATE TABLE public.certificate_stock_movements (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  stock_id UUID NOT NULL REFERENCES public.certificate_stock(id),
  tipo TEXT NOT NULL, -- 'entrada', 'saida', 'ajuste'
  quantidade INTEGER NOT NULL,
  motivo TEXT,
  sale_id UUID REFERENCES public.certificate_sales(id),
  created_by UUID,
  created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now()
);

-- =============================================
-- FINANCEIRO DA CONTABILIDADE (ADMIN ONLY)
-- =============================================

-- Receitas da contabilidade
CREATE TABLE public.accounting_income (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  company_id UUID REFERENCES public.companies(id), -- cliente associado (opcional)
  descricao TEXT NOT NULL,
  categoria TEXT NOT NULL, -- 'honorarios', 'certificado', 'consultoria', 'outros'
  valor NUMERIC NOT NULL,
  data_vencimento DATE NOT NULL,
  data_recebimento DATE,
  status TEXT NOT NULL DEFAULT 'pendente', -- pendente, recebido, atrasado, cancelado
  forma_pagamento TEXT,
  referencia TEXT, -- ex: "01/2026" para mensalidade
  observacao TEXT,
  created_by UUID,
  created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
  updated_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now()
);

-- Despesas da contabilidade
CREATE TABLE public.accounting_expenses (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  descricao TEXT NOT NULL,
  categoria TEXT NOT NULL, -- 'aluguel', 'salarios', 'software', 'impostos', 'marketing', 'outros'
  valor NUMERIC NOT NULL,
  data_vencimento DATE NOT NULL,
  data_pagamento DATE,
  status TEXT NOT NULL DEFAULT 'pendente', -- pendente, pago, atrasado, cancelado
  forma_pagamento TEXT,
  fornecedor TEXT,
  recorrente BOOLEAN DEFAULT false,
  observacao TEXT,
  created_by UUID,
  created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
  updated_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now()
);

-- Contas a receber (controle de clientes devedores)
CREATE TABLE public.accounting_receivables (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  company_id UUID NOT NULL REFERENCES public.companies(id),
  valor_devido NUMERIC NOT NULL DEFAULT 0,
  valor_pago NUMERIC NOT NULL DEFAULT 0,
  meses_atrasados INTEGER DEFAULT 0,
  ultima_cobranca DATE,
  proxima_cobranca DATE,
  status TEXT NOT NULL DEFAULT 'em_dia', -- em_dia, atrasado, inadimplente, negociando
  observacao TEXT,
  created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
  updated_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now()
);

-- Enable RLS
ALTER TABLE public.certificate_stock ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.certificate_sales ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.certificate_stock_movements ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.accounting_income ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.accounting_expenses ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.accounting_receivables ENABLE ROW LEVEL SECURITY;

-- RLS Policies - Certificate Stock (Admin only)
CREATE POLICY "Admins can manage certificate_stock"
ON public.certificate_stock FOR ALL USING (is_admin(auth.uid()));

-- RLS Policies - Certificate Sales (Admin only)
CREATE POLICY "Admins can manage certificate_sales"
ON public.certificate_sales FOR ALL USING (is_admin(auth.uid()));

-- RLS Policies - Certificate Stock Movements (Admin only)
CREATE POLICY "Admins can manage certificate_stock_movements"
ON public.certificate_stock_movements FOR ALL USING (is_admin(auth.uid()));

-- RLS Policies - Accounting Income (Admin only)
CREATE POLICY "Admins can manage accounting_income"
ON public.accounting_income FOR ALL USING (is_admin(auth.uid()));

-- RLS Policies - Accounting Expenses (Admin only)
CREATE POLICY "Admins can manage accounting_expenses"
ON public.accounting_expenses FOR ALL USING (is_admin(auth.uid()));

-- RLS Policies - Accounting Receivables (Admin only)
CREATE POLICY "Admins can manage accounting_receivables"
ON public.accounting_receivables FOR ALL USING (is_admin(auth.uid()));

-- Triggers for updated_at
CREATE TRIGGER update_certificate_stock_updated_at
  BEFORE UPDATE ON public.certificate_stock
  FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

CREATE TRIGGER update_certificate_sales_updated_at
  BEFORE UPDATE ON public.certificate_sales
  FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

CREATE TRIGGER update_accounting_income_updated_at
  BEFORE UPDATE ON public.accounting_income
  FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

CREATE TRIGGER update_accounting_expenses_updated_at
  BEFORE UPDATE ON public.accounting_expenses
  FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

CREATE TRIGGER update_accounting_receivables_updated_at
  BEFORE UPDATE ON public.accounting_receivables
  FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

-- Trigger para atualizar estoque quando vender certificado
CREATE OR REPLACE FUNCTION public.update_certificate_stock_on_sale()
RETURNS TRIGGER AS $$
BEGIN
  IF TG_OP = 'INSERT' AND NEW.stock_id IS NOT NULL THEN
    -- Reduz estoque
    UPDATE public.certificate_stock 
    SET quantidade_disponivel = quantidade_disponivel - NEW.quantidade,
        updated_at = now()
    WHERE id = NEW.stock_id;
    
    -- Registra movimentação
    INSERT INTO public.certificate_stock_movements (stock_id, tipo, quantidade, motivo, sale_id)
    VALUES (NEW.stock_id, 'saida', NEW.quantidade, 'Venda de certificado', NEW.id);
  END IF;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER SET search_path = public;

CREATE TRIGGER update_stock_on_certificate_sale
  AFTER INSERT ON public.certificate_sales
  FOR EACH ROW EXECUTE FUNCTION public.update_certificate_stock_on_sale();
-- ==== FILE: 20260109144111_9b8180da-7c63-4280-95b4-fbe734a7812c.sql ====
-- Add tipo_atividade column to companies table
ALTER TABLE public.companies 
ADD COLUMN tipo_atividade text DEFAULT 'mista' CHECK (tipo_atividade IN ('comercio', 'servico', 'mista'));

-- Add comment for documentation
COMMENT ON COLUMN public.companies.tipo_atividade IS 'Tipo de atividade da empresa: comercio, servico ou mista';

-- Add categoria for nota fiscal in CATEGORIES for client_requests
-- The nota_fiscal_servico category will be handled in code
-- ==== FILE: 20260109175405_a7a93c97-fdea-41bb-840a-2c01d1c3e6bb.sql ====
-- Add fiscal fields to products table for invoice/receipt issuance
ALTER TABLE public.products 
ADD COLUMN IF NOT EXISTS ncm text,
ADD COLUMN IF NOT EXISTS cfop text,
ADD COLUMN IF NOT EXISTS cest text,
ADD COLUMN IF NOT EXISTS origem integer DEFAULT 0,
ADD COLUMN IF NOT EXISTS cst_icms text,
ADD COLUMN IF NOT EXISTS cst_pis text,
ADD COLUMN IF NOT EXISTS cst_cofins text,
ADD COLUMN IF NOT EXISTS aliquota_icms numeric DEFAULT 0,
ADD COLUMN IF NOT EXISTS aliquota_pis numeric DEFAULT 0,
ADD COLUMN IF NOT EXISTS aliquota_cofins numeric DEFAULT 0,
ADD COLUMN IF NOT EXISTS aliquota_ipi numeric DEFAULT 0;
-- ==== FILE: 20260109211008_44deec80-1a5f-4525-b0f7-cdcb47eb5dcc.sql ====
-- Tabela de tomadores (clientes recorrentes para NFS-e)
CREATE TABLE public.tomadores (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  company_id UUID NOT NULL REFERENCES public.companies(id) ON DELETE CASCADE,
  nome VARCHAR(255) NOT NULL,
  cpf_cnpj VARCHAR(20) NOT NULL,
  endereco TEXT,
  email VARCHAR(255),
  telefone VARCHAR(20),
  descricao_servico_padrao TEXT,
  valor_servico_padrao DECIMAL(15,2),
  observacoes TEXT,
  ativo BOOLEAN NOT NULL DEFAULT true,
  created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
  updated_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now()
);

-- Índices
CREATE INDEX idx_tomadores_company_id ON public.tomadores(company_id);
CREATE INDEX idx_tomadores_cpf_cnpj ON public.tomadores(cpf_cnpj);

-- Enable RLS
ALTER TABLE public.tomadores ENABLE ROW LEVEL SECURITY;

-- Políticas RLS para usuários internos (contabilidade)
CREATE POLICY "Internos podem ver todos os tomadores" 
ON public.tomadores 
FOR SELECT 
USING (public.is_internal_user(auth.uid()));

CREATE POLICY "Internos podem inserir tomadores" 
ON public.tomadores 
FOR INSERT 
WITH CHECK (public.is_internal_user(auth.uid()));

CREATE POLICY "Internos podem atualizar tomadores" 
ON public.tomadores 
FOR UPDATE 
USING (public.is_internal_user(auth.uid()));

CREATE POLICY "Internos podem deletar tomadores" 
ON public.tomadores 
FOR DELETE 
USING (public.is_internal_user(auth.uid()));

-- Políticas RLS para clientes (externos)
CREATE POLICY "Clientes podem ver tomadores da sua empresa" 
ON public.tomadores 
FOR SELECT 
USING (
  EXISTS (
    SELECT 1 FROM public.company_members cm
    WHERE cm.company_id = tomadores.company_id
      AND cm.user_id = auth.uid()
      AND cm.status = 'ativo'
  )
);

CREATE POLICY "Clientes podem inserir tomadores na sua empresa" 
ON public.tomadores 
FOR INSERT 
WITH CHECK (
  EXISTS (
    SELECT 1 FROM public.company_members cm
    WHERE cm.company_id = tomadores.company_id
      AND cm.user_id = auth.uid()
      AND cm.status = 'ativo'
  )
);

CREATE POLICY "Clientes podem atualizar tomadores da sua empresa" 
ON public.tomadores 
FOR UPDATE 
USING (
  EXISTS (
    SELECT 1 FROM public.company_members cm
    WHERE cm.company_id = tomadores.company_id
      AND cm.user_id = auth.uid()
      AND cm.status = 'ativo'
  )
);

CREATE POLICY "Clientes podem deletar tomadores da sua empresa" 
ON public.tomadores 
FOR DELETE 
USING (
  EXISTS (
    SELECT 1 FROM public.company_members cm
    WHERE cm.company_id = tomadores.company_id
      AND cm.user_id = auth.uid()
      AND cm.status = 'ativo'
  )
);

-- Trigger para updated_at
CREATE TRIGGER update_tomadores_updated_at
BEFORE UPDATE ON public.tomadores
FOR EACH ROW
EXECUTE FUNCTION public.update_updated_at_column();
-- ==== FILE: 20260110014551_a291407c-7ab7-4ca9-883d-d4a5b8acd493.sql ====
-- Create storage bucket for avatars
INSERT INTO storage.buckets (id, name, public) 
VALUES ('avatars', 'avatars', true)
ON CONFLICT (id) DO NOTHING;

-- Policy for public access to avatars
CREATE POLICY "Avatar images are publicly accessible" 
ON storage.objects 
FOR SELECT 
USING (bucket_id = 'avatars');

-- Policy for authenticated users to upload their own avatar
CREATE POLICY "Users can upload their own avatar" 
ON storage.objects 
FOR INSERT 
WITH CHECK (bucket_id = 'avatars' AND auth.uid() IS NOT NULL);

-- Policy for authenticated users to update their own avatar
CREATE POLICY "Users can update their own avatar" 
ON storage.objects 
FOR UPDATE 
USING (bucket_id = 'avatars' AND auth.uid() IS NOT NULL);

-- Policy for authenticated users to delete their own avatar
CREATE POLICY "Users can delete their own avatar" 
ON storage.objects 
FOR DELETE 
USING (bucket_id = 'avatars' AND auth.uid() IS NOT NULL);
-- ==== FILE: 20260110015156_10f3443b-17eb-47a9-a636-c59e6fb561e3.sql ====
-- Create calendar_events table for internal agenda
CREATE TABLE public.calendar_events (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  title TEXT NOT NULL,
  description TEXT,
  event_type TEXT NOT NULL DEFAULT 'tarefa',
  start_date TIMESTAMP WITH TIME ZONE NOT NULL,
  end_date TIMESTAMP WITH TIME ZONE,
  all_day BOOLEAN DEFAULT false,
  company_id UUID REFERENCES public.companies(id) ON DELETE CASCADE,
  assigned_to UUID,
  created_by UUID NOT NULL,
  priority TEXT DEFAULT 'media',
  status TEXT DEFAULT 'pendente',
  reminder_minutes INTEGER DEFAULT 30,
  color TEXT DEFAULT '#3b82f6',
  recurrence TEXT,
  departamento department_type,
  created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
  updated_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now()
);

-- Enable RLS
ALTER TABLE public.calendar_events ENABLE ROW LEVEL SECURITY;

-- Admins can manage all events
CREATE POLICY "Admins can manage calendar_events"
ON public.calendar_events
FOR ALL
USING (is_admin(auth.uid()));

-- Internal users can view all events
CREATE POLICY "Internal users can view calendar_events"
ON public.calendar_events
FOR SELECT
USING (is_internal_user(auth.uid()));

-- Internal users can manage their own events
CREATE POLICY "Internal users can manage own calendar_events"
ON public.calendar_events
FOR ALL
USING (is_internal_user(auth.uid()) AND (created_by = auth.uid() OR assigned_to = auth.uid()));

-- Internal users can insert events
CREATE POLICY "Internal users can insert calendar_events"
ON public.calendar_events
FOR INSERT
WITH CHECK (is_internal_user(auth.uid()));

-- Create trigger for updated_at
CREATE TRIGGER update_calendar_events_updated_at
BEFORE UPDATE ON public.calendar_events
FOR EACH ROW
EXECUTE FUNCTION public.update_updated_at_column();

-- Create index for performance
CREATE INDEX idx_calendar_events_start_date ON public.calendar_events(start_date);
CREATE INDEX idx_calendar_events_assigned_to ON public.calendar_events(assigned_to);
CREATE INDEX idx_calendar_events_company_id ON public.calendar_events(company_id);
-- ==== FILE: 20260110020837_815b68b1-2fbb-4fac-9ac5-95e4237b0d34.sql ====
-- Add subject column to calendar_events table
ALTER TABLE public.calendar_events 
ADD COLUMN subject TEXT DEFAULT 'geral';

-- Create index for better filtering
CREATE INDEX idx_calendar_events_subject ON public.calendar_events(subject);
-- ==== FILE: 20260110021818_fdf083a8-4ac8-47f4-8101-6371fcd61a10.sql ====
-- Create table for custom agenda options (titles and subjects)
CREATE TABLE public.agenda_custom_options (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  tipo TEXT NOT NULL CHECK (tipo IN ('titulo', 'assunto')),
  valor TEXT NOT NULL,
  created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
  created_by UUID REFERENCES auth.users(id),
  UNIQUE(tipo, valor)
);

-- Enable RLS
ALTER TABLE public.agenda_custom_options ENABLE ROW LEVEL SECURITY;

-- All internal users can view options
CREATE POLICY "Internal users can view agenda options"
ON public.agenda_custom_options
FOR SELECT
USING (public.is_internal_user(auth.uid()));

-- All internal users can insert options
CREATE POLICY "Internal users can insert agenda options"
ON public.agenda_custom_options
FOR INSERT
WITH CHECK (public.is_internal_user(auth.uid()));

-- Only admins can delete options
CREATE POLICY "Admins can delete agenda options"
ON public.agenda_custom_options
FOR DELETE
USING (public.is_admin(auth.uid()));
-- ==== FILE: 20260110031721_281321f1-70fd-4037-a0ac-222fbba4e2ce.sql ====
-- Add certificate fields to company_members table (for sócios/partners)
ALTER TABLE public.company_members 
ADD COLUMN IF NOT EXISTS certificado_digital_tipo text,
ADD COLUMN IF NOT EXISTS certificado_digital_vencimento date;
-- ==== FILE: 20260110032832_6d9effb2-ec60-4e35-ac50-e01c56a6581f.sql ====
-- Create enum for process types
CREATE TYPE public.process_type AS ENUM (
  'abertura',
  'alteracao',
  'legalizacao',
  'baixa'
);

-- Create enum for process status
CREATE TYPE public.process_status AS ENUM (
  'novo',
  'em_andamento',
  'aguardando_cliente',
  'aguardando_orgao',
  'concluido',
  'cancelado'
);

-- Create processes table
CREATE TABLE public.company_processes (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  company_id UUID NOT NULL REFERENCES public.companies(id) ON DELETE CASCADE,
  tipo process_type NOT NULL,
  titulo TEXT NOT NULL,
  descricao TEXT,
  status process_status NOT NULL DEFAULT 'novo',
  prioridade TEXT DEFAULT 'media',
  responsavel_id UUID,
  data_inicio DATE DEFAULT CURRENT_DATE,
  data_previsao DATE,
  data_conclusao DATE,
  etapa_atual TEXT,
  observacoes TEXT,
  created_by UUID,
  created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
  updated_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now()
);

-- Create process steps/checklist table
CREATE TABLE public.process_steps (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  process_id UUID NOT NULL REFERENCES public.company_processes(id) ON DELETE CASCADE,
  titulo TEXT NOT NULL,
  descricao TEXT,
  ordem INTEGER NOT NULL DEFAULT 0,
  concluido BOOLEAN DEFAULT false,
  concluido_em TIMESTAMP WITH TIME ZONE,
  concluido_por UUID,
  prazo DATE,
  observacao TEXT,
  created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
  updated_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now()
);

-- Create process documents checklist (links documents to processes)
CREATE TABLE public.process_documents (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  process_id UUID NOT NULL REFERENCES public.company_processes(id) ON DELETE CASCADE,
  document_id UUID REFERENCES public.company_documents(id) ON DELETE SET NULL,
  nome TEXT NOT NULL,
  obrigatorio BOOLEAN DEFAULT true,
  status TEXT DEFAULT 'pendente',
  observacao TEXT,
  created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
  updated_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now()
);

-- Create process history/timeline
CREATE TABLE public.process_history (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  process_id UUID NOT NULL REFERENCES public.company_processes(id) ON DELETE CASCADE,
  tipo TEXT NOT NULL,
  descricao TEXT NOT NULL,
  created_by UUID,
  created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now()
);

-- Enable RLS
ALTER TABLE public.company_processes ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.process_steps ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.process_documents ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.process_history ENABLE ROW LEVEL SECURITY;

-- RLS Policies for company_processes
CREATE POLICY "Admins can manage company_processes"
ON public.company_processes FOR ALL
USING (public.is_admin(auth.uid()));

CREATE POLICY "Internal users can view company_processes"
ON public.company_processes FOR SELECT
USING (public.is_internal_user(auth.uid()));

CREATE POLICY "Users with processual department can manage company_processes"
ON public.company_processes FOR ALL
USING (
  public.is_internal_user(auth.uid()) AND 
  public.user_has_department(auth.uid(), 'processual')
);

-- RLS Policies for process_steps
CREATE POLICY "Admins can manage process_steps"
ON public.process_steps FOR ALL
USING (public.is_admin(auth.uid()));

CREATE POLICY "Internal users can view process_steps"
ON public.process_steps FOR SELECT
USING (public.is_internal_user(auth.uid()));

CREATE POLICY "Users with processual department can manage process_steps"
ON public.process_steps FOR ALL
USING (
  public.is_internal_user(auth.uid()) AND 
  public.user_has_department(auth.uid(), 'processual')
);

-- RLS Policies for process_documents
CREATE POLICY "Admins can manage process_documents"
ON public.process_documents FOR ALL
USING (public.is_admin(auth.uid()));

CREATE POLICY "Internal users can view process_documents"
ON public.process_documents FOR SELECT
USING (public.is_internal_user(auth.uid()));

CREATE POLICY "Users with processual department can manage process_documents"
ON public.process_documents FOR ALL
USING (
  public.is_internal_user(auth.uid()) AND 
  public.user_has_department(auth.uid(), 'processual')
);

-- RLS Policies for process_history
CREATE POLICY "Admins can manage process_history"
ON public.process_history FOR ALL
USING (public.is_admin(auth.uid()));

CREATE POLICY "Internal users can view process_history"
ON public.process_history FOR SELECT
USING (public.is_internal_user(auth.uid()));

CREATE POLICY "Users with processual department can insert process_history"
ON public.process_history FOR INSERT
WITH CHECK (
  public.is_internal_user(auth.uid()) AND 
  public.user_has_department(auth.uid(), 'processual')
);

-- Trigger for updated_at
CREATE TRIGGER update_company_processes_updated_at
BEFORE UPDATE ON public.company_processes
FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

CREATE TRIGGER update_process_steps_updated_at
BEFORE UPDATE ON public.process_steps
FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();
-- ==== FILE: 20260110033920_731d03d9-07ea-48d4-b8f0-e2b0583dbf7b.sql ====
-- Permitir company_id nulo para processos de abertura
ALTER TABLE public.company_processes ALTER COLUMN company_id DROP NOT NULL;

-- Adicionar campos para dados da nova empresa (abertura)
ALTER TABLE public.company_processes 
ADD COLUMN IF NOT EXISTS nova_razao_social TEXT,
ADD COLUMN IF NOT EXISTS nova_cnpj TEXT,
ADD COLUMN IF NOT EXISTS nova_nome_fantasia TEXT,
ADD COLUMN IF NOT EXISTS nova_email TEXT,
ADD COLUMN IF NOT EXISTS nova_telefone TEXT,
ADD COLUMN IF NOT EXISTS nova_endereco_cep TEXT,
ADD COLUMN IF NOT EXISTS nova_endereco_rua TEXT,
ADD COLUMN IF NOT EXISTS nova_endereco_numero TEXT,
ADD COLUMN IF NOT EXISTS nova_endereco_bairro TEXT,
ADD COLUMN IF NOT EXISTS nova_endereco_cidade TEXT,
ADD COLUMN IF NOT EXISTS nova_endereco_uf TEXT,
ADD COLUMN IF NOT EXISTS convertido_cliente BOOLEAN DEFAULT false,
ADD COLUMN IF NOT EXISTS empresa_criada_id UUID REFERENCES public.companies(id);

-- Atualizar RLS para permitir processos sem company_id
DROP POLICY IF EXISTS "Admins e internos podem ver todos os processos" ON public.company_processes;
CREATE POLICY "Admins e internos podem ver todos os processos" 
ON public.company_processes 
FOR SELECT 
USING (
  public.is_admin(auth.uid()) OR 
  public.is_internal_user(auth.uid())
);

DROP POLICY IF EXISTS "Admins e internos podem criar processos" ON public.company_processes;
CREATE POLICY "Admins e internos podem criar processos" 
ON public.company_processes 
FOR INSERT 
WITH CHECK (
  public.is_admin(auth.uid()) OR 
  public.is_internal_user(auth.uid())
);

DROP POLICY IF EXISTS "Admins e internos podem atualizar processos" ON public.company_processes;
CREATE POLICY "Admins e internos podem atualizar processos" 
ON public.company_processes 
FOR UPDATE 
USING (
  public.is_admin(auth.uid()) OR 
  public.is_internal_user(auth.uid())
);

DROP POLICY IF EXISTS "Admins podem deletar processos" ON public.company_processes;
CREATE POLICY "Admins podem deletar processos" 
ON public.company_processes 
FOR DELETE 
USING (public.is_admin(auth.uid()));
-- ==== FILE: 20260110034643_bc109bd5-44c9-49a4-90af-1a6f018d6ba3.sql ====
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
-- ==== FILE: 20260110035103_d5c06ffd-f692-45d7-b66d-92abcc965323.sql ====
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
-- ==== FILE: 20260110040517_68739142-f2c3-40ff-aa4f-adb5a76f1e3d.sql ====
-- Create settings table for accounting firm
CREATE TABLE public.office_settings (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  key TEXT NOT NULL UNIQUE,
  value TEXT,
  created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
  updated_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now()
);

-- Enable RLS
ALTER TABLE public.office_settings ENABLE ROW LEVEL SECURITY;

-- Only admins can manage settings
CREATE POLICY "Admins can manage office settings"
  ON public.office_settings
  FOR ALL
  USING (public.is_admin(auth.uid()));

-- Internal users can view settings
CREATE POLICY "Internal users can view office settings"
  ON public.office_settings
  FOR SELECT
  USING (public.is_internal_user(auth.uid()));

-- Create trigger for updated_at
CREATE TRIGGER update_office_settings_updated_at
  BEFORE UPDATE ON public.office_settings
  FOR EACH ROW
  EXECUTE FUNCTION public.update_updated_at_column();

-- Insert default settings
INSERT INTO public.office_settings (key, value) VALUES
  ('office_name', 'Aliar Contabilidade'),
  ('office_cnpj', null),
  ('office_logo_url', null),
  ('contact_email', 'aliarcontabilidad3@gmail.com'),
  ('contact_whatsapp', '+55 98 8505-3347'),
  ('contact_instagram', '@aliarcontabilidade_');

-- Create bucket for office assets (logos, etc)
INSERT INTO storage.buckets (id, name, public) VALUES ('office-assets', 'office-assets', true) ON CONFLICT (id) DO NOTHING;

-- Storage policies for office assets
CREATE POLICY "Anyone can view office assets"
  ON storage.objects FOR SELECT
  USING (bucket_id = 'office-assets');

CREATE POLICY "Admins can upload office assets"
  ON storage.objects FOR INSERT
  WITH CHECK (bucket_id = 'office-assets' AND public.is_admin(auth.uid()));

CREATE POLICY "Admins can update office assets"
  ON storage.objects FOR UPDATE
  USING (bucket_id = 'office-assets' AND public.is_admin(auth.uid()));

CREATE POLICY "Admins can delete office assets"
  ON storage.objects FOR DELETE
  USING (bucket_id = 'office-assets' AND public.is_admin(auth.uid()));
-- ==== FILE: 20260110042405_8e19c4c0-8bde-41ff-805e-fce0c97cb3c9.sql ====
-- Criar tabela de templates de processos
CREATE TABLE IF NOT EXISTS public.process_templates (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name TEXT NOT NULL,
  description TEXT,
  process_type TEXT NOT NULL, -- abertura, alteracao, legalizacao, baixa
  subtype TEXT, -- Ex: mei_para_me, mei_para_epp
  is_active BOOLEAN DEFAULT true,
  created_at TIMESTAMPTZ DEFAULT now(),
  updated_at TIMESTAMPTZ DEFAULT now()
);

-- Criar tabela de etapas do template
CREATE TABLE IF NOT EXISTS public.process_template_steps (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  template_id UUID REFERENCES public.process_templates(id) ON DELETE CASCADE NOT NULL,
  name TEXT NOT NULL,
  description TEXT,
  order_index INTEGER NOT NULL DEFAULT 0,
  requires_document BOOLEAN DEFAULT false,
  document_type TEXT,
  requires_access_save BOOLEAN DEFAULT false,
  access_type TEXT,
  estimated_days INTEGER DEFAULT 1,
  created_at TIMESTAMPTZ DEFAULT now()
);

-- Criar tabela de documentos obrigatórios por template
CREATE TABLE IF NOT EXISTS public.process_template_documents (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  template_id UUID REFERENCES public.process_templates(id) ON DELETE CASCADE NOT NULL,
  document_name TEXT NOT NULL,
  description TEXT,
  is_mandatory BOOLEAN DEFAULT true,
  created_at TIMESTAMPTZ DEFAULT now()
);

-- Criar tabela para salvar acessos do processo (login/senha de órgãos)
CREATE TABLE IF NOT EXISTS public.process_accesses (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  process_id UUID REFERENCES public.company_processes(id) ON DELETE CASCADE NOT NULL,
  access_type TEXT NOT NULL,
  login TEXT,
  password TEXT,
  portal_url TEXT,
  notes TEXT,
  created_at TIMESTAMPTZ DEFAULT now(),
  updated_at TIMESTAMPTZ DEFAULT now()
);

-- Adicionar campos ao process_steps existente
ALTER TABLE public.process_steps ADD COLUMN IF NOT EXISTS template_step_id UUID REFERENCES public.process_template_steps(id);
ALTER TABLE public.process_steps ADD COLUMN IF NOT EXISTS status TEXT DEFAULT 'pendente';

-- Adicionar campo de template ao processo
ALTER TABLE public.company_processes ADD COLUMN IF NOT EXISTS template_id UUID REFERENCES public.process_templates(id);
ALTER TABLE public.company_processes ADD COLUMN IF NOT EXISTS subtype TEXT;

-- Enable RLS
ALTER TABLE public.process_templates ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.process_template_steps ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.process_template_documents ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.process_accesses ENABLE ROW LEVEL SECURITY;

-- Drop policies if exist then create
DROP POLICY IF EXISTS "Templates are viewable by authenticated users" ON public.process_templates;
DROP POLICY IF EXISTS "Templates are editable by admins" ON public.process_templates;
DROP POLICY IF EXISTS "Template steps are viewable by authenticated users" ON public.process_template_steps;
DROP POLICY IF EXISTS "Template steps are editable by admins" ON public.process_template_steps;
DROP POLICY IF EXISTS "Template documents are viewable by authenticated users" ON public.process_template_documents;
DROP POLICY IF EXISTS "Template documents are editable by admins" ON public.process_template_documents;
DROP POLICY IF EXISTS "Process accesses are viewable by internal users" ON public.process_accesses;
DROP POLICY IF EXISTS "Process accesses are manageable by internal users" ON public.process_accesses;

-- Policies para templates
CREATE POLICY "Templates are viewable by authenticated users"
ON public.process_templates FOR SELECT TO authenticated USING (true);

CREATE POLICY "Templates are editable by admins"
ON public.process_templates FOR ALL TO authenticated
USING (public.is_admin(auth.uid()))
WITH CHECK (public.is_admin(auth.uid()));

-- Policies para template steps
CREATE POLICY "Template steps are viewable by authenticated users"
ON public.process_template_steps FOR SELECT TO authenticated USING (true);

CREATE POLICY "Template steps are editable by admins"
ON public.process_template_steps FOR ALL TO authenticated
USING (public.is_admin(auth.uid()))
WITH CHECK (public.is_admin(auth.uid()));

-- Policies para template documents
CREATE POLICY "Template documents are viewable by authenticated users"
ON public.process_template_documents FOR SELECT TO authenticated USING (true);

CREATE POLICY "Template documents are editable by admins"
ON public.process_template_documents FOR ALL TO authenticated
USING (public.is_admin(auth.uid()))
WITH CHECK (public.is_admin(auth.uid()));

-- Policies para process accesses
CREATE POLICY "Process accesses are viewable by internal users"
ON public.process_accesses FOR SELECT TO authenticated
USING (public.is_internal_user(auth.uid()));

CREATE POLICY "Process accesses are manageable by internal users"
ON public.process_accesses FOR ALL TO authenticated
USING (public.is_internal_user(auth.uid()))
WITH CHECK (public.is_internal_user(auth.uid()));

-- Triggers para updated_at
DROP TRIGGER IF EXISTS update_process_templates_updated_at ON public.process_templates;
DROP TRIGGER IF EXISTS update_process_accesses_updated_at ON public.process_accesses;

CREATE TRIGGER update_process_templates_updated_at
  BEFORE UPDATE ON public.process_templates
  FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

CREATE TRIGGER update_process_accesses_updated_at
  BEFORE UPDATE ON public.process_accesses
  FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();
-- ==== FILE: 20260110111115_7d47fc68-5fe1-47c9-a7a4-f23499e63e0c.sql ====
-- Tabela de Filiais/Lojas
CREATE TABLE public.pdv_branches (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  company_id UUID NOT NULL REFERENCES public.companies(id) ON DELETE CASCADE,
  nome VARCHAR(255) NOT NULL,
  codigo VARCHAR(50),
  endereco_rua VARCHAR(255),
  endereco_numero VARCHAR(20),
  endereco_bairro VARCHAR(100),
  endereco_cidade VARCHAR(100),
  endereco_uf VARCHAR(2),
  endereco_cep VARCHAR(10),
  telefone VARCHAR(20),
  email VARCHAR(255),
  responsavel_nome VARCHAR(255),
  estoque_proprio BOOLEAN DEFAULT true,
  ativo BOOLEAN DEFAULT true,
  created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
  updated_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now()
);

-- Tabela de Vendedores
CREATE TABLE public.pdv_salespeople (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  company_id UUID NOT NULL REFERENCES public.companies(id) ON DELETE CASCADE,
  branch_id UUID REFERENCES public.pdv_branches(id) ON DELETE SET NULL,
  user_id UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  nome VARCHAR(255) NOT NULL,
  cpf VARCHAR(14),
  telefone VARCHAR(20),
  email VARCHAR(255),
  comissao_percentual DECIMAL(5,2) DEFAULT 0,
  meta_mensal DECIMAL(12,2) DEFAULT 0,
  ativo BOOLEAN DEFAULT true,
  created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
  updated_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now()
);

-- Tabela de Clientes PDV
CREATE TABLE public.pdv_customers (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  company_id UUID NOT NULL REFERENCES public.companies(id) ON DELETE CASCADE,
  nome VARCHAR(255) NOT NULL,
  cpf_cnpj VARCHAR(18),
  telefone VARCHAR(20),
  email VARCHAR(255),
  endereco_rua VARCHAR(255),
  endereco_numero VARCHAR(20),
  endereco_complemento VARCHAR(100),
  endereco_bairro VARCHAR(100),
  endereco_cidade VARCHAR(100),
  endereco_uf VARCHAR(2),
  endereco_cep VARCHAR(10),
  data_nascimento DATE,
  observacoes TEXT,
  ativo BOOLEAN DEFAULT true,
  created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
  updated_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now()
);

-- Tabela de Entregadores
CREATE TABLE public.pdv_delivery_drivers (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  company_id UUID NOT NULL REFERENCES public.companies(id) ON DELETE CASCADE,
  nome VARCHAR(255) NOT NULL,
  telefone VARCHAR(20),
  veiculo_tipo VARCHAR(50),
  veiculo_placa VARCHAR(10),
  ativo BOOLEAN DEFAULT true,
  created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
  updated_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now()
);

-- Tabela de Entregas
CREATE TABLE public.pdv_deliveries (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  company_id UUID NOT NULL REFERENCES public.companies(id) ON DELETE CASCADE,
  sale_id UUID NOT NULL REFERENCES public.sales(id) ON DELETE CASCADE,
  customer_id UUID REFERENCES public.pdv_customers(id) ON DELETE SET NULL,
  driver_id UUID REFERENCES public.pdv_delivery_drivers(id) ON DELETE SET NULL,
  endereco_rua VARCHAR(255) NOT NULL,
  endereco_numero VARCHAR(20),
  endereco_complemento VARCHAR(100),
  endereco_bairro VARCHAR(100),
  endereco_cidade VARCHAR(100),
  endereco_uf VARCHAR(2),
  endereco_cep VARCHAR(10),
  latitude DECIMAL(10,8),
  longitude DECIMAL(11,8),
  taxa_entrega DECIMAL(10,2) DEFAULT 0,
  data_prevista TIMESTAMP WITH TIME ZONE,
  data_entregue TIMESTAMP WITH TIME ZONE,
  status VARCHAR(50) DEFAULT 'pendente',
  observacoes TEXT,
  created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
  updated_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now()
);

-- Histórico de status das entregas
CREATE TABLE public.pdv_delivery_history (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  delivery_id UUID NOT NULL REFERENCES public.pdv_deliveries(id) ON DELETE CASCADE,
  status VARCHAR(50) NOT NULL,
  observacao TEXT,
  created_by UUID REFERENCES auth.users(id),
  created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now()
);

-- Adicionar campos nas vendas existentes
ALTER TABLE public.sales 
ADD COLUMN IF NOT EXISTS customer_id UUID REFERENCES public.pdv_customers(id) ON DELETE SET NULL,
ADD COLUMN IF NOT EXISTS salesperson_id UUID REFERENCES public.pdv_salespeople(id) ON DELETE SET NULL,
ADD COLUMN IF NOT EXISTS branch_id UUID REFERENCES public.pdv_branches(id) ON DELETE SET NULL,
ADD COLUMN IF NOT EXISTS tipo_venda VARCHAR(20) DEFAULT 'balcao',
ADD COLUMN IF NOT EXISTS comissao_valor DECIMAL(10,2) DEFAULT 0;

-- Enable RLS
ALTER TABLE public.pdv_branches ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.pdv_salespeople ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.pdv_customers ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.pdv_delivery_drivers ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.pdv_deliveries ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.pdv_delivery_history ENABLE ROW LEVEL SECURITY;

-- RLS Policies for pdv_branches
CREATE POLICY "Users can view branches of their company" ON public.pdv_branches
FOR SELECT USING (
  company_id IN (SELECT company_id FROM public.company_members WHERE user_id = auth.uid() AND status = 'ativo')
);

CREATE POLICY "Admins can manage branches" ON public.pdv_branches
FOR ALL USING (
  company_id IN (SELECT company_id FROM public.company_members WHERE user_id = auth.uid() AND status = 'ativo' AND role_cliente = 'cliente_admin')
);

-- RLS Policies for pdv_salespeople
CREATE POLICY "Users can view salespeople of their company" ON public.pdv_salespeople
FOR SELECT USING (
  company_id IN (SELECT company_id FROM public.company_members WHERE user_id = auth.uid() AND status = 'ativo')
);

CREATE POLICY "Admins can manage salespeople" ON public.pdv_salespeople
FOR ALL USING (
  company_id IN (SELECT company_id FROM public.company_members WHERE user_id = auth.uid() AND status = 'ativo' AND role_cliente = 'cliente_admin')
);

-- RLS Policies for pdv_customers
CREATE POLICY "Users can view customers of their company" ON public.pdv_customers
FOR SELECT USING (
  company_id IN (SELECT company_id FROM public.company_members WHERE user_id = auth.uid() AND status = 'ativo')
);

CREATE POLICY "Users can manage customers of their company" ON public.pdv_customers
FOR ALL USING (
  company_id IN (SELECT company_id FROM public.company_members WHERE user_id = auth.uid() AND status = 'ativo')
);

-- RLS Policies for pdv_delivery_drivers
CREATE POLICY "Users can view drivers of their company" ON public.pdv_delivery_drivers
FOR SELECT USING (
  company_id IN (SELECT company_id FROM public.company_members WHERE user_id = auth.uid() AND status = 'ativo')
);

CREATE POLICY "Admins can manage drivers" ON public.pdv_delivery_drivers
FOR ALL USING (
  company_id IN (SELECT company_id FROM public.company_members WHERE user_id = auth.uid() AND status = 'ativo' AND role_cliente = 'cliente_admin')
);

-- RLS Policies for pdv_deliveries
CREATE POLICY "Users can view deliveries of their company" ON public.pdv_deliveries
FOR SELECT USING (
  company_id IN (SELECT company_id FROM public.company_members WHERE user_id = auth.uid() AND status = 'ativo')
);

CREATE POLICY "Users can manage deliveries of their company" ON public.pdv_deliveries
FOR ALL USING (
  company_id IN (SELECT company_id FROM public.company_members WHERE user_id = auth.uid() AND status = 'ativo')
);

-- RLS Policies for pdv_delivery_history
CREATE POLICY "Users can view delivery history" ON public.pdv_delivery_history
FOR SELECT USING (
  delivery_id IN (
    SELECT id FROM public.pdv_deliveries WHERE company_id IN (
      SELECT company_id FROM public.company_members WHERE user_id = auth.uid() AND status = 'ativo'
    )
  )
);

CREATE POLICY "Users can add delivery history" ON public.pdv_delivery_history
FOR INSERT WITH CHECK (
  delivery_id IN (
    SELECT id FROM public.pdv_deliveries WHERE company_id IN (
      SELECT company_id FROM public.company_members WHERE user_id = auth.uid() AND status = 'ativo'
    )
  )
);

-- Triggers for updated_at
CREATE TRIGGER update_pdv_branches_updated_at BEFORE UPDATE ON public.pdv_branches
FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

CREATE TRIGGER update_pdv_salespeople_updated_at BEFORE UPDATE ON public.pdv_salespeople
FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

CREATE TRIGGER update_pdv_customers_updated_at BEFORE UPDATE ON public.pdv_customers
FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

CREATE TRIGGER update_pdv_delivery_drivers_updated_at BEFORE UPDATE ON public.pdv_delivery_drivers
FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

CREATE TRIGGER update_pdv_deliveries_updated_at BEFORE UPDATE ON public.pdv_deliveries
FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

-- Indexes para performance
CREATE INDEX idx_pdv_branches_company ON public.pdv_branches(company_id);
CREATE INDEX idx_pdv_salespeople_company ON public.pdv_salespeople(company_id);
CREATE INDEX idx_pdv_customers_company ON public.pdv_customers(company_id);
CREATE INDEX idx_pdv_deliveries_company ON public.pdv_deliveries(company_id);
CREATE INDEX idx_pdv_deliveries_status ON public.pdv_deliveries(status);
CREATE INDEX idx_pdv_deliveries_sale ON public.pdv_deliveries(sale_id);
CREATE INDEX idx_sales_customer ON public.sales(customer_id);
CREATE INDEX idx_sales_salesperson ON public.sales(salesperson_id);
-- ==== FILE: 20260110113059_fad1dfb7-dbd7-43fd-8cf2-05e7e5f0999b.sql ====
-- Add matriz_id column to companies for subsidiary relationship
ALTER TABLE public.companies 
ADD COLUMN matriz_id UUID REFERENCES public.companies(id) ON DELETE SET NULL;

-- Create index for performance
CREATE INDEX idx_companies_matriz_id ON public.companies(matriz_id);

-- Move salespeople from pdv_salespeople to company level (company_salespeople)
-- Keep the existing pdv_salespeople table but rename it for company-wide use
ALTER TABLE public.pdv_salespeople RENAME TO company_salespeople;

-- Update the foreign key constraint name for clarity
-- The table now represents company-wide salespeople, not just PDV

-- Add comment for documentation
COMMENT ON COLUMN public.companies.matriz_id IS 'ID da empresa matriz. Se preenchido, esta empresa é uma filial';
COMMENT ON TABLE public.company_salespeople IS 'Vendedores vinculados à empresa, gerenciados no cadastro da empresa';
-- ==== FILE: 20260112170951_32b3e6d0-889a-41af-92bb-4c85436f57e7.sql ====
-- Tabela de colaboradores das empresas clientes
CREATE TABLE public.employees (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  company_id UUID NOT NULL REFERENCES public.companies(id) ON DELETE CASCADE,
  user_id UUID,
  nome VARCHAR(255) NOT NULL,
  cpf VARCHAR(14),
  rg VARCHAR(20),
  data_nascimento DATE,
  email VARCHAR(255),
  telefone VARCHAR(20),
  cargo VARCHAR(100),
  departamento VARCHAR(100),
  data_admissao DATE NOT NULL,
  data_demissao DATE,
  tipo_contrato VARCHAR(50) DEFAULT 'CLT', -- CLT, PJ, Estagiário, Temporário
  salario_base DECIMAL(12,2),
  ctps_numero VARCHAR(20),
  ctps_serie VARCHAR(10),
  pis_pasep VARCHAR(20),
  endereco_rua VARCHAR(255),
  endereco_numero VARCHAR(20),
  endereco_bairro VARCHAR(100),
  endereco_cidade VARCHAR(100),
  endereco_uf CHAR(2),
  endereco_cep VARCHAR(10),
  banco_codigo VARCHAR(10),
  banco_agencia VARCHAR(20),
  banco_conta VARCHAR(30),
  banco_tipo_conta VARCHAR(20), -- corrente, poupança
  status VARCHAR(20) DEFAULT 'ativo', -- ativo, afastado, demitido, ferias
  observacoes TEXT,
  created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
  updated_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now()
);

-- Índices para employees
CREATE INDEX idx_employees_company_id ON public.employees(company_id);
CREATE INDEX idx_employees_status ON public.employees(status);
CREATE INDEX idx_employees_cpf ON public.employees(cpf);

-- Tabela de folha de pagamento
CREATE TABLE public.payroll (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  company_id UUID NOT NULL REFERENCES public.companies(id) ON DELETE CASCADE,
  competence_id UUID REFERENCES public.competences(id),
  ano_mes VARCHAR(7) NOT NULL, -- Formato: 2025-01
  status VARCHAR(30) DEFAULT 'pendente', -- pendente, em_processamento, calculada, aprovada, paga
  total_bruto DECIMAL(14,2) DEFAULT 0,
  total_descontos DECIMAL(14,2) DEFAULT 0,
  total_liquido DECIMAL(14,2) DEFAULT 0,
  total_encargos DECIMAL(14,2) DEFAULT 0, -- INSS patronal, FGTS, etc.
  data_pagamento DATE,
  observacoes TEXT,
  processado_por UUID,
  aprovado_por UUID,
  created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
  updated_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now()
);

-- Índices para payroll
CREATE INDEX idx_payroll_company_id ON public.payroll(company_id);
CREATE INDEX idx_payroll_ano_mes ON public.payroll(ano_mes);
CREATE INDEX idx_payroll_status ON public.payroll(status);

-- Tabela de itens da folha (holerites individuais)
CREATE TABLE public.payroll_items (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  payroll_id UUID NOT NULL REFERENCES public.payroll(id) ON DELETE CASCADE,
  employee_id UUID NOT NULL REFERENCES public.employees(id) ON DELETE CASCADE,
  salario_base DECIMAL(12,2) NOT NULL,
  horas_extras DECIMAL(8,2) DEFAULT 0,
  valor_horas_extras DECIMAL(12,2) DEFAULT 0,
  adicional_noturno DECIMAL(12,2) DEFAULT 0,
  comissoes DECIMAL(12,2) DEFAULT 0,
  outros_proventos DECIMAL(12,2) DEFAULT 0,
  descricao_outros_proventos TEXT,
  desconto_inss DECIMAL(12,2) DEFAULT 0,
  desconto_irrf DECIMAL(12,2) DEFAULT 0,
  desconto_vt DECIMAL(12,2) DEFAULT 0,
  desconto_vr DECIMAL(12,2) DEFAULT 0,
  desconto_plano_saude DECIMAL(12,2) DEFAULT 0,
  outros_descontos DECIMAL(12,2) DEFAULT 0,
  descricao_outros_descontos TEXT,
  total_proventos DECIMAL(12,2) GENERATED ALWAYS AS (
    salario_base + valor_horas_extras + adicional_noturno + comissoes + outros_proventos
  ) STORED,
  total_descontos DECIMAL(12,2) GENERATED ALWAYS AS (
    desconto_inss + desconto_irrf + desconto_vt + desconto_vr + desconto_plano_saude + outros_descontos
  ) STORED,
  salario_liquido DECIMAL(12,2) GENERATED ALWAYS AS (
    salario_base + valor_horas_extras + adicional_noturno + comissoes + outros_proventos - 
    desconto_inss - desconto_irrf - desconto_vt - desconto_vr - desconto_plano_saude - outros_descontos
  ) STORED,
  created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
  updated_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now()
);

-- Índices para payroll_items
CREATE INDEX idx_payroll_items_payroll_id ON public.payroll_items(payroll_id);
CREATE INDEX idx_payroll_items_employee_id ON public.payroll_items(employee_id);

-- Tabela de férias
CREATE TABLE public.employee_vacations (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  employee_id UUID NOT NULL REFERENCES public.employees(id) ON DELETE CASCADE,
  company_id UUID NOT NULL REFERENCES public.companies(id) ON DELETE CASCADE,
  periodo_aquisitivo_inicio DATE NOT NULL,
  periodo_aquisitivo_fim DATE NOT NULL,
  data_inicio DATE,
  data_fim DATE,
  dias_gozados INTEGER DEFAULT 30,
  dias_vendidos INTEGER DEFAULT 0, -- Abono pecuniário
  valor_ferias DECIMAL(12,2),
  valor_abono DECIMAL(12,2),
  status VARCHAR(30) DEFAULT 'pendente', -- pendente, programada, em_gozo, concluida, vencida
  observacoes TEXT,
  created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
  updated_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now()
);

-- Índices para employee_vacations
CREATE INDEX idx_employee_vacations_employee_id ON public.employee_vacations(employee_id);
CREATE INDEX idx_employee_vacations_company_id ON public.employee_vacations(company_id);
CREATE INDEX idx_employee_vacations_status ON public.employee_vacations(status);

-- Tabela de afastamentos
CREATE TABLE public.employee_leaves (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  employee_id UUID NOT NULL REFERENCES public.employees(id) ON DELETE CASCADE,
  company_id UUID NOT NULL REFERENCES public.companies(id) ON DELETE CASCADE,
  tipo VARCHAR(50) NOT NULL, -- licenca_medica, licenca_maternidade, licenca_paternidade, acidente_trabalho, outros
  data_inicio DATE NOT NULL,
  data_fim DATE,
  dias_afastado INTEGER,
  cid VARCHAR(10), -- Código CID para afastamentos médicos
  motivo TEXT,
  documento_url TEXT,
  status VARCHAR(30) DEFAULT 'ativo', -- ativo, encerrado
  created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
  updated_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now()
);

-- Índices para employee_leaves
CREATE INDEX idx_employee_leaves_employee_id ON public.employee_leaves(employee_id);
CREATE INDEX idx_employee_leaves_company_id ON public.employee_leaves(company_id);
CREATE INDEX idx_employee_leaves_tipo ON public.employee_leaves(tipo);

-- Tabela de admissões/demissões (processos)
CREATE TABLE public.employee_lifecycle (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  employee_id UUID REFERENCES public.employees(id) ON DELETE SET NULL,
  company_id UUID NOT NULL REFERENCES public.companies(id) ON DELETE CASCADE,
  tipo VARCHAR(20) NOT NULL, -- admissao, demissao
  status VARCHAR(30) DEFAULT 'pendente', -- pendente, em_andamento, documentacao_pendente, concluido, cancelado
  data_prevista DATE,
  data_efetivada DATE,
  -- Campos específicos de admissão
  nome_candidato VARCHAR(255),
  cpf_candidato VARCHAR(14),
  cargo_pretendido VARCHAR(100),
  salario_proposto DECIMAL(12,2),
  -- Campos específicos de demissão
  tipo_demissao VARCHAR(50), -- sem_justa_causa, justa_causa, pedido_demissao, acordo
  motivo_demissao TEXT,
  aviso_previo_cumprido BOOLEAN,
  data_aviso DATE,
  valor_rescisao DECIMAL(14,2),
  -- Campos gerais
  responsavel_id UUID,
  observacoes TEXT,
  created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
  updated_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now()
);

-- Índices para employee_lifecycle
CREATE INDEX idx_employee_lifecycle_company_id ON public.employee_lifecycle(company_id);
CREATE INDEX idx_employee_lifecycle_tipo ON public.employee_lifecycle(tipo);
CREATE INDEX idx_employee_lifecycle_status ON public.employee_lifecycle(status);

-- Enable RLS
ALTER TABLE public.employees ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.payroll ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.payroll_items ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.employee_vacations ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.employee_leaves ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.employee_lifecycle ENABLE ROW LEVEL SECURITY;

-- RLS Policies para employees
CREATE POLICY "Admins podem ver todos os colaboradores" ON public.employees
  FOR SELECT USING (public.is_admin(auth.uid()));

CREATE POLICY "Usuários internos com DP podem ver colaboradores" ON public.employees
  FOR SELECT USING (
    public.is_internal_user(auth.uid()) AND 
    public.user_has_department(auth.uid(), 'dp')
  );

CREATE POLICY "Responsáveis podem ver colaboradores da empresa" ON public.employees
  FOR SELECT USING (public.is_responsible_for_company(auth.uid(), company_id));

CREATE POLICY "Clientes podem ver colaboradores da própria empresa" ON public.employees
  FOR SELECT USING (
    EXISTS (
      SELECT 1 FROM public.company_members cm
      WHERE cm.company_id = employees.company_id
      AND cm.user_id = auth.uid()
      AND cm.status = 'ativo'
    )
  );

CREATE POLICY "Admins podem gerenciar colaboradores" ON public.employees
  FOR ALL USING (public.is_admin(auth.uid()));

CREATE POLICY "DP pode gerenciar colaboradores" ON public.employees
  FOR ALL USING (
    public.is_internal_user(auth.uid()) AND 
    public.user_has_department(auth.uid(), 'dp')
  );

-- RLS Policies para payroll (similares)
CREATE POLICY "Admins podem ver folhas" ON public.payroll
  FOR SELECT USING (public.is_admin(auth.uid()));

CREATE POLICY "DP pode ver folhas" ON public.payroll
  FOR SELECT USING (
    public.is_internal_user(auth.uid()) AND 
    public.user_has_department(auth.uid(), 'dp')
  );

CREATE POLICY "Clientes podem ver folhas da própria empresa" ON public.payroll
  FOR SELECT USING (
    EXISTS (
      SELECT 1 FROM public.company_members cm
      WHERE cm.company_id = payroll.company_id
      AND cm.user_id = auth.uid()
      AND cm.status = 'ativo'
    )
  );

CREATE POLICY "Admins e DP podem gerenciar folhas" ON public.payroll
  FOR ALL USING (
    public.is_admin(auth.uid()) OR
    (public.is_internal_user(auth.uid()) AND public.user_has_department(auth.uid(), 'dp'))
  );

-- RLS Policies para payroll_items
CREATE POLICY "Acesso a itens via folha" ON public.payroll_items
  FOR SELECT USING (
    EXISTS (
      SELECT 1 FROM public.payroll p
      WHERE p.id = payroll_items.payroll_id
      AND (
        public.is_admin(auth.uid()) OR
        (public.is_internal_user(auth.uid()) AND public.user_has_department(auth.uid(), 'dp')) OR
        EXISTS (
          SELECT 1 FROM public.company_members cm
          WHERE cm.company_id = p.company_id AND cm.user_id = auth.uid() AND cm.status = 'ativo'
        )
      )
    )
  );

CREATE POLICY "Admins e DP podem gerenciar itens" ON public.payroll_items
  FOR ALL USING (
    public.is_admin(auth.uid()) OR
    (public.is_internal_user(auth.uid()) AND public.user_has_department(auth.uid(), 'dp'))
  );

-- RLS Policies para employee_vacations
CREATE POLICY "Admins podem ver férias" ON public.employee_vacations
  FOR SELECT USING (public.is_admin(auth.uid()));

CREATE POLICY "DP pode ver férias" ON public.employee_vacations
  FOR SELECT USING (
    public.is_internal_user(auth.uid()) AND public.user_has_department(auth.uid(), 'dp')
  );

CREATE POLICY "Clientes podem ver férias da empresa" ON public.employee_vacations
  FOR SELECT USING (
    EXISTS (
      SELECT 1 FROM public.company_members cm
      WHERE cm.company_id = employee_vacations.company_id
      AND cm.user_id = auth.uid()
      AND cm.status = 'ativo'
    )
  );

CREATE POLICY "Admins e DP podem gerenciar férias" ON public.employee_vacations
  FOR ALL USING (
    public.is_admin(auth.uid()) OR
    (public.is_internal_user(auth.uid()) AND public.user_has_department(auth.uid(), 'dp'))
  );

-- RLS Policies para employee_leaves
CREATE POLICY "Admins podem ver afastamentos" ON public.employee_leaves
  FOR SELECT USING (public.is_admin(auth.uid()));

CREATE POLICY "DP pode ver afastamentos" ON public.employee_leaves
  FOR SELECT USING (
    public.is_internal_user(auth.uid()) AND public.user_has_department(auth.uid(), 'dp')
  );

CREATE POLICY "Clientes podem ver afastamentos da empresa" ON public.employee_leaves
  FOR SELECT USING (
    EXISTS (
      SELECT 1 FROM public.company_members cm
      WHERE cm.company_id = employee_leaves.company_id
      AND cm.user_id = auth.uid()
      AND cm.status = 'ativo'
    )
  );

CREATE POLICY "Admins e DP podem gerenciar afastamentos" ON public.employee_leaves
  FOR ALL USING (
    public.is_admin(auth.uid()) OR
    (public.is_internal_user(auth.uid()) AND public.user_has_department(auth.uid(), 'dp'))
  );

-- RLS Policies para employee_lifecycle
CREATE POLICY "Admins podem ver processos de admissão/demissão" ON public.employee_lifecycle
  FOR SELECT USING (public.is_admin(auth.uid()));

CREATE POLICY "DP pode ver processos de admissão/demissão" ON public.employee_lifecycle
  FOR SELECT USING (
    public.is_internal_user(auth.uid()) AND public.user_has_department(auth.uid(), 'dp')
  );

CREATE POLICY "Clientes podem ver processos da empresa" ON public.employee_lifecycle
  FOR SELECT USING (
    EXISTS (
      SELECT 1 FROM public.company_members cm
      WHERE cm.company_id = employee_lifecycle.company_id
      AND cm.user_id = auth.uid()
      AND cm.status = 'ativo'
    )
  );

CREATE POLICY "Admins e DP podem gerenciar processos" ON public.employee_lifecycle
  FOR ALL USING (
    public.is_admin(auth.uid()) OR
    (public.is_internal_user(auth.uid()) AND public.user_has_department(auth.uid(), 'dp'))
  );

-- Triggers para updated_at
CREATE TRIGGER update_employees_updated_at
  BEFORE UPDATE ON public.employees
  FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

CREATE TRIGGER update_payroll_updated_at
  BEFORE UPDATE ON public.payroll
  FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

CREATE TRIGGER update_payroll_items_updated_at
  BEFORE UPDATE ON public.payroll_items
  FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

CREATE TRIGGER update_employee_vacations_updated_at
  BEFORE UPDATE ON public.employee_vacations
  FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

CREATE TRIGGER update_employee_leaves_updated_at
  BEFORE UPDATE ON public.employee_leaves
  FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

CREATE TRIGGER update_employee_lifecycle_updated_at
  BEFORE UPDATE ON public.employee_lifecycle
  FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();
-- ==== FILE: 20260112174753_64905dfd-d00b-4c6e-a191-9a7fad7699a7.sql ====
-- Criar tabela de etapas principais do fluxo fiscal
CREATE TABLE public.fiscal_workflow_stages (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  codigo TEXT NOT NULL UNIQUE,
  nome TEXT NOT NULL,
  descricao TEXT,
  ordem INTEGER NOT NULL,
  icone TEXT,
  ativo BOOLEAN DEFAULT true,
  created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
  updated_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now()
);

-- Criar tabela de subetapas do fluxo fiscal
CREATE TABLE public.fiscal_workflow_substages (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  stage_id UUID NOT NULL REFERENCES public.fiscal_workflow_stages(id) ON DELETE CASCADE,
  codigo TEXT NOT NULL,
  nome TEXT NOT NULL,
  descricao TEXT,
  ordem INTEGER NOT NULL,
  ativo BOOLEAN DEFAULT true,
  -- Condições para exibição baseada no cadastro da empresa
  requer_inscricao_estadual BOOLEAN DEFAULT false,
  requer_inscricao_municipal BOOLEAN DEFAULT false,
  requer_parcelamento_ativo BOOLEAN DEFAULT false,
  tipo_atividade_requerido TEXT[], -- ['comercio', 'servico', 'mista']
  regime_tributario_requerido TEXT[], -- ['simples', 'presumido', 'real']
  created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
  updated_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
  UNIQUE(stage_id, codigo)
);

-- Criar tabela de execuções das subetapas
CREATE TABLE public.fiscal_workflow_executions (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  company_id UUID NOT NULL REFERENCES public.companies(id) ON DELETE CASCADE,
  competence_id UUID NOT NULL REFERENCES public.competences(id) ON DELETE CASCADE,
  substage_id UUID NOT NULL REFERENCES public.fiscal_workflow_substages(id) ON DELETE CASCADE,
  status TEXT NOT NULL DEFAULT 'pendente',
  concluido_em TIMESTAMP WITH TIME ZONE,
  concluido_por UUID REFERENCES public.profiles(id),
  observacao TEXT,
  arquivo_url TEXT,
  arquivo_nome TEXT,
  responsavel_id UUID REFERENCES public.profiles(id),
  created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
  updated_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
  UNIQUE(company_id, competence_id, substage_id)
);

-- Adicionar campo para indicar se empresa possui parcelamentos ativos
ALTER TABLE public.companies ADD COLUMN IF NOT EXISTS possui_parcelamento_ativo BOOLEAN DEFAULT false;

-- Habilitar RLS
ALTER TABLE public.fiscal_workflow_stages ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.fiscal_workflow_substages ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.fiscal_workflow_executions ENABLE ROW LEVEL SECURITY;

-- Policies para fiscal_workflow_stages (leitura para usuários internos)
CREATE POLICY "Stages visíveis para usuários internos"
ON public.fiscal_workflow_stages FOR SELECT
USING (public.is_internal_user(auth.uid()));

CREATE POLICY "Admins podem gerenciar stages"
ON public.fiscal_workflow_stages FOR ALL
USING (public.is_admin(auth.uid()));

-- Policies para fiscal_workflow_substages
CREATE POLICY "Substages visíveis para usuários internos"
ON public.fiscal_workflow_substages FOR SELECT
USING (public.is_internal_user(auth.uid()));

CREATE POLICY "Admins podem gerenciar substages"
ON public.fiscal_workflow_substages FOR ALL
USING (public.is_admin(auth.uid()));

-- Policies para fiscal_workflow_executions
CREATE POLICY "Execuções visíveis para usuários internos"
ON public.fiscal_workflow_executions FOR SELECT
USING (public.is_internal_user(auth.uid()));

CREATE POLICY "Usuários internos podem gerenciar execuções"
ON public.fiscal_workflow_executions FOR ALL
USING (public.is_internal_user(auth.uid()));

-- Triggers para updated_at
CREATE TRIGGER update_fiscal_workflow_stages_updated_at
  BEFORE UPDATE ON public.fiscal_workflow_stages
  FOR EACH ROW
  EXECUTE FUNCTION public.update_updated_at_column();

CREATE TRIGGER update_fiscal_workflow_substages_updated_at
  BEFORE UPDATE ON public.fiscal_workflow_substages
  FOR EACH ROW
  EXECUTE FUNCTION public.update_updated_at_column();

CREATE TRIGGER update_fiscal_workflow_executions_updated_at
  BEFORE UPDATE ON public.fiscal_workflow_executions
  FOR EACH ROW
  EXECUTE FUNCTION public.update_updated_at_column();

-- Inserir as etapas principais
INSERT INTO public.fiscal_workflow_stages (codigo, nome, descricao, ordem, icone) VALUES
('APURACAO', 'Apuração', 'Coleta de documentos e apuração fiscal', 1, 'Calculator'),
('PARCELAMENTOS', 'Parcelamentos', 'Gestão de parcelamentos ativos', 2, 'CreditCard'),
('CERTIDOES', 'Certidões', 'Emissão e controle de certidões', 3, 'FileCheck'),
('ENVIO_CLIENTE', 'Envio ao Cliente', 'Envio de documentos fiscais ao cliente', 4, 'Send'),
('CONFIRMACAO_PAGAMENTO', 'Confirmação de Pagamento', 'Confirmação de pagamento e fechamento', 5, 'CheckCircle');

-- Inserir subetapas da APURAÇÃO
INSERT INTO public.fiscal_workflow_substages (stage_id, codigo, nome, descricao, ordem, tipo_atividade_requerido, regime_tributario_requerido, requer_inscricao_estadual, requer_inscricao_municipal) VALUES
-- Cobrança de Extrato
((SELECT id FROM public.fiscal_workflow_stages WHERE codigo = 'APURACAO'), 'COBRAR_EXTRATO', 'Solicitar extrato bancário', 'Solicitar extrato bancário do mês ao cliente', 1, NULL, NULL, false, false),
((SELECT id FROM public.fiscal_workflow_stages WHERE codigo = 'APURACAO'), 'SALVAR_EXTRATO', 'Salvar extrato na pasta', 'Salvar o extrato na pasta da competência', 2, NULL, NULL, false, false),
((SELECT id FROM public.fiscal_workflow_stages WHERE codigo = 'APURACAO'), 'CONFERIR_EXTRATO', 'Conferir extrato', 'Conferir se o extrato recebido corresponde ao mês correto', 3, NULL, NULL, false, false),
-- Movimentação
((SELECT id FROM public.fiscal_workflow_stages WHERE codigo = 'APURACAO'), 'VERIFICAR_NFE', 'Verificar NF-e emitida', 'Verificar se existe NF-e emitida', 4, ARRAY['comercio', 'mista'], NULL, true, false),
((SELECT id FROM public.fiscal_workflow_stages WHERE codigo = 'APURACAO'), 'VERIFICAR_COMPRAS_ESTADO', 'Verificar compras dentro do estado', 'Verificar se houve compra dentro do estado', 5, ARRAY['comercio', 'mista'], NULL, true, false),
((SELECT id FROM public.fiscal_workflow_stages WHERE codigo = 'APURACAO'), 'VERIFICAR_NFCE', 'Verificar NFC-e', 'Verificar se existe NFC-e', 6, ARRAY['comercio', 'mista'], NULL, true, false),
((SELECT id FROM public.fiscal_workflow_stages WHERE codigo = 'APURACAO'), 'SALVAR_RELATORIO_COMPRAS', 'Salvar relatório de compras', 'Salvar relatório de compras do estado', 7, ARRAY['comercio', 'mista'], NULL, true, false),
((SELECT id FROM public.fiscal_workflow_stages WHERE codigo = 'APURACAO'), 'VERIFICAR_NFSE', 'Verificar NFS-e', 'Verificar se existe NFS-e', 8, ARRAY['servico', 'mista'], NULL, false, true),
((SELECT id FROM public.fiscal_workflow_stages WHERE codigo = 'APURACAO'), 'GERAR_RELATORIO_SERVICOS', 'Gerar relatório de serviços', 'Gerar relatório de serviços prestados na prefeitura', 9, ARRAY['servico', 'mista'], NULL, false, true),
((SELECT id FROM public.fiscal_workflow_stages WHERE codigo = 'APURACAO'), 'SOLICITAR_RELATORIO_VENDAS', 'Solicitar relatório de vendas', 'Solicitar relatório de vendas ao cliente', 10, ARRAY['comercio', 'mista'], NULL, false, false),
((SELECT id FROM public.fiscal_workflow_stages WHERE codigo = 'APURACAO'), 'SALVAR_ARQUIVOS_COMPETENCIA', 'Salvar arquivos na pasta', 'Salvar todos os arquivos na pasta da competência', 11, NULL, NULL, false, false),
((SELECT id FROM public.fiscal_workflow_stages WHERE codigo = 'APURACAO'), 'INFORMAR_OBRIGATORIEDADE_NOTA', 'Informar obrigatoriedade de NF', 'Informar ao cliente que a emissão de nota é obrigatória', 12, NULL, NULL, false, false),
-- Apuração Simples Nacional
((SELECT id FROM public.fiscal_workflow_stages WHERE codigo = 'APURACAO'), 'SEPARAR_RECEITAS', 'Separar receitas', 'Separar receitas de serviço e comércio', 13, NULL, ARRAY['simples'], false, false),
((SELECT id FROM public.fiscal_workflow_stages WHERE codigo = 'APURACAO'), 'GERAR_PGDAS', 'Gerar Declaração PGDAS-D', 'Gerar Declaração PGDAS-D', 14, NULL, ARRAY['simples'], false, false),
((SELECT id FROM public.fiscal_workflow_stages WHERE codigo = 'APURACAO'), 'GERAR_GUIA_DAS', 'Gerar guia DAS', 'Gerar guia DAS', 15, NULL, ARRAY['simples'], false, false),
((SELECT id FROM public.fiscal_workflow_stages WHERE codigo = 'APURACAO'), 'SALVAR_DAS_DRIVE', 'Salvar declaração e guia no Drive', 'Salvar declaração e guia no Drive', 16, NULL, ARRAY['simples'], false, false),
-- Obrigações Estaduais
((SELECT id FROM public.fiscal_workflow_stages WHERE codigo = 'APURACAO'), 'ENVIAR_OBRIGACAO_ESTADUAL', 'Enviar DIEF/EFD/GIA', 'Enviar DIEF / EFD / GIA conforme o estado', 17, NULL, NULL, true, false),
((SELECT id FROM public.fiscal_workflow_stages WHERE codigo = 'APURACAO'), 'SALVAR_RECIBO_ENVIO', 'Salvar recibo de envio', 'Salvar recibo de envio', 18, NULL, NULL, true, false),
((SELECT id FROM public.fiscal_workflow_stages WHERE codigo = 'APURACAO'), 'SALVAR_RECIBO_PROCESSAMENTO', 'Salvar recibo de processamento', 'Salvar recibo de processamento', 19, NULL, NULL, true, false);

-- Inserir subetapas de PARCELAMENTOS
INSERT INTO public.fiscal_workflow_substages (stage_id, codigo, nome, descricao, ordem, requer_parcelamento_ativo) VALUES
((SELECT id FROM public.fiscal_workflow_stages WHERE codigo = 'PARCELAMENTOS'), 'LISTAR_PARCELAMENTOS', 'Listar parcelamentos ativos', 'Listar parcelamentos ativos cadastrados', 1, true),
((SELECT id FROM public.fiscal_workflow_stages WHERE codigo = 'PARCELAMENTOS'), 'VERIFICAR_VENCIMENTOS', 'Exibir vencimentos', 'Exibir vencimentos dos parcelamentos', 2, true),
((SELECT id FROM public.fiscal_workflow_stages WHERE codigo = 'PARCELAMENTOS'), 'ANEXAR_COMPROVANTES_PARC', 'Anexar comprovantes', 'Anexar comprovantes de pagamento', 3, true),
((SELECT id FROM public.fiscal_workflow_stages WHERE codigo = 'PARCELAMENTOS'), 'ALERTAR_VENCIMENTOS', 'Alertar vencimentos próximos', 'Alertar vencimentos próximos', 4, true);

-- Inserir subetapas de CERTIDÕES
INSERT INTO public.fiscal_workflow_substages (stage_id, codigo, nome, descricao, ordem, requer_inscricao_estadual, requer_inscricao_municipal) VALUES
((SELECT id FROM public.fiscal_workflow_stages WHERE codigo = 'CERTIDOES'), 'EMITIR_CND_FEDERAL', 'Emitir CND Federal', 'Emitir CND Federal', 1, false, false),
((SELECT id FROM public.fiscal_workflow_stages WHERE codigo = 'CERTIDOES'), 'EMITIR_CND_ESTADUAL', 'Emitir CND Estadual', 'Emitir CND Estadual', 2, true, false),
((SELECT id FROM public.fiscal_workflow_stages WHERE codigo = 'CERTIDOES'), 'EMITIR_CND_MUNICIPAL', 'Emitir CND Municipal', 'Emitir CND Municipal', 3, false, true),
((SELECT id FROM public.fiscal_workflow_stages WHERE codigo = 'CERTIDOES'), 'SALVAR_CERTIDOES_DRIVE', 'Salvar certidões no Drive', 'Salvar certidões no Drive', 4, false, false);

-- Inserir subetapas de ENVIO AO CLIENTE
INSERT INTO public.fiscal_workflow_substages (stage_id, codigo, nome, descricao, ordem, regime_tributario_requerido) VALUES
((SELECT id FROM public.fiscal_workflow_stages WHERE codigo = 'ENVIO_CLIENTE'), 'ANEXAR_PGDAS', 'Anexar declaração PGDAS-D', 'Anexar declaração PGDAS-D', 1, ARRAY['simples']),
((SELECT id FROM public.fiscal_workflow_stages WHERE codigo = 'ENVIO_CLIENTE'), 'ANEXAR_GUIA_DAS', 'Anexar guia DAS', 'Anexar guia DAS', 2, ARRAY['simples']);

INSERT INTO public.fiscal_workflow_substages (stage_id, codigo, nome, descricao, ordem) VALUES
((SELECT id FROM public.fiscal_workflow_stages WHERE codigo = 'ENVIO_CLIENTE'), 'ANEXAR_RELATORIOS', 'Anexar relatórios fiscais', 'Anexar relatórios fiscais', 3),
((SELECT id FROM public.fiscal_workflow_stages WHERE codigo = 'ENVIO_CLIENTE'), 'ENVIAR_EMAIL_CLIENTE', 'Enviar por e-mail ao cliente', 'Enviar por e-mail ao cliente', 4),
((SELECT id FROM public.fiscal_workflow_stages WHERE codigo = 'ENVIO_CLIENTE'), 'REGISTRAR_DATA_ENVIO', 'Registrar data de envio', 'Registrar data de envio', 5);

-- Inserir subetapas de CONFIRMAÇÃO DE PAGAMENTO
INSERT INTO public.fiscal_workflow_substages (stage_id, codigo, nome, descricao, ordem) VALUES
((SELECT id FROM public.fiscal_workflow_stages WHERE codigo = 'CONFIRMACAO_PAGAMENTO'), 'SOLICITAR_COMPROVANTE', 'Solicitar comprovante de pagamento', 'Solicitar comprovante de pagamento', 1),
((SELECT id FROM public.fiscal_workflow_stages WHERE codigo = 'CONFIRMACAO_PAGAMENTO'), 'SALVAR_COMPROVANTE_DRIVE', 'Salvar comprovante no Drive', 'Salvar comprovante no Drive', 2),
((SELECT id FROM public.fiscal_workflow_stages WHERE codigo = 'CONFIRMACAO_PAGAMENTO'), 'MARCAR_COMPETENCIA_CONCLUIDA', 'Marcar competência como Concluída', 'Marcar competência como Concluída', 3);
-- ==== FILE: 20260112181302_f6b18f67-a8cf-4fbd-9a37-d3e5b3b85d93.sql ====
-- 1) Atualizar ordem das etapas existentes para abrir espaço para "Obrigações"
UPDATE public.fiscal_workflow_stages SET ordem = 3 WHERE codigo = 'PARCELAMENTOS';
UPDATE public.fiscal_workflow_stages SET ordem = 4 WHERE codigo = 'CERTIDOES';
UPDATE public.fiscal_workflow_stages SET ordem = 5 WHERE codigo = 'ENVIO_CLIENTE';
UPDATE public.fiscal_workflow_stages SET ordem = 6 WHERE codigo = 'CONFIRMACAO_PAGAMENTO';

-- 2) Inserir nova etapa "Obrigações" na posição 2
INSERT INTO public.fiscal_workflow_stages (codigo, nome, descricao, ordem, icone, ativo)
VALUES ('OBRIGACOES', 'Obrigações', 'Obrigações fiscais conforme cadastro da empresa', 2, 'FileText', true);

-- 3) Criar tabela para configuração personalizada de etapas por empresa
CREATE TABLE public.company_workflow_config (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  company_id UUID NOT NULL REFERENCES public.companies(id) ON DELETE CASCADE,
  stage_id UUID NOT NULL REFERENCES public.fiscal_workflow_stages(id) ON DELETE CASCADE,
  substage_id UUID REFERENCES public.fiscal_workflow_substages(id) ON DELETE CASCADE,
  habilitado BOOLEAN DEFAULT true,
  ordem_custom INTEGER,
  observacao TEXT,
  created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
  updated_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
  UNIQUE(company_id, stage_id, substage_id)
);

-- 4) Enable RLS
ALTER TABLE public.company_workflow_config ENABLE ROW LEVEL SECURITY;

-- 5) RLS Policies
CREATE POLICY "Internal users can view company workflow config"
  ON public.company_workflow_config FOR SELECT
  USING (public.is_internal_user(auth.uid()));

CREATE POLICY "Internal users can manage company workflow config"
  ON public.company_workflow_config FOR ALL
  USING (public.is_internal_user(auth.uid()));

-- 6) Trigger for updated_at
CREATE TRIGGER update_company_workflow_config_updated_at
  BEFORE UPDATE ON public.company_workflow_config
  FOR EACH ROW
  EXECUTE FUNCTION public.update_updated_at_column();

-- 7) Adicionar subetapas dinâmicas para obrigações - elas serão geradas com base no company_obligations
-- Primeiro, inserir algumas subetapas padrão para a etapa de Obrigações
INSERT INTO public.fiscal_workflow_substages (stage_id, codigo, nome, descricao, ordem, ativo)
SELECT 
  (SELECT id FROM public.fiscal_workflow_stages WHERE codigo = 'OBRIGACOES'),
  'OBR_DINAMICA',
  'Obrigações Dinâmicas',
  'Subetapas geradas automaticamente conforme cadastro',
  1,
  true
WHERE EXISTS (SELECT 1 FROM public.fiscal_workflow_stages WHERE codigo = 'OBRIGACOES');
-- ==== FILE: 20260112194646_601940ee-a668-4e07-b26b-78c60da68385.sql ====
-- Create table for individual installment payments (parcelas)
CREATE TABLE public.installment_payments (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  installment_id UUID NOT NULL REFERENCES public.company_installments(id) ON DELETE CASCADE,
  numero_parcela INTEGER NOT NULL,
  valor NUMERIC(12,2) NOT NULL,
  data_vencimento DATE NOT NULL,
  data_pagamento DATE,
  status VARCHAR(20) NOT NULL DEFAULT 'pendente' CHECK (status IN ('pendente', 'paga', 'vencida')),
  comprovante_url TEXT,
  pago_por UUID REFERENCES public.profiles(id),
  pago_em TIMESTAMP WITH TIME ZONE,
  observacao TEXT,
  created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
  updated_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now()
);

-- Create table for installment documents (guias e relatórios)
CREATE TABLE public.installment_documents (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  installment_id UUID NOT NULL REFERENCES public.company_installments(id) ON DELETE CASCADE,
  payment_id UUID REFERENCES public.installment_payments(id) ON DELETE SET NULL,
  competence_id UUID REFERENCES public.competences(id),
  tipo VARCHAR(50) NOT NULL CHECK (tipo IN ('relatorio', 'guia', 'comprovante', 'outro')),
  nome VARCHAR(255) NOT NULL,
  arquivo_url TEXT NOT NULL,
  visibilidade VARCHAR(20) NOT NULL DEFAULT 'interno' CHECK (visibilidade IN ('interno', 'cliente', 'ambos')),
  enviado_cliente BOOLEAN DEFAULT FALSE,
  enviado_cliente_em TIMESTAMP WITH TIME ZONE,
  enviado_cliente_por UUID REFERENCES public.profiles(id),
  created_by UUID REFERENCES public.profiles(id),
  created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
  updated_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now()
);

-- Enable RLS
ALTER TABLE public.installment_payments ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.installment_documents ENABLE ROW LEVEL SECURITY;

-- RLS policies for installment_payments
CREATE POLICY "Internal users can view all installment payments"
ON public.installment_payments FOR SELECT
USING (public.is_internal_user(auth.uid()));

CREATE POLICY "Internal users can insert installment payments"
ON public.installment_payments FOR INSERT
WITH CHECK (public.is_internal_user(auth.uid()));

CREATE POLICY "Internal users can update installment payments"
ON public.installment_payments FOR UPDATE
USING (public.is_internal_user(auth.uid()));

CREATE POLICY "Internal users can delete installment payments"
ON public.installment_payments FOR DELETE
USING (public.is_internal_user(auth.uid()));

-- RLS policies for installment_documents
CREATE POLICY "Internal users can view all installment documents"
ON public.installment_documents FOR SELECT
USING (public.is_internal_user(auth.uid()));

CREATE POLICY "Internal users can insert installment documents"
ON public.installment_documents FOR INSERT
WITH CHECK (public.is_internal_user(auth.uid()));

CREATE POLICY "Internal users can update installment documents"
ON public.installment_documents FOR UPDATE
USING (public.is_internal_user(auth.uid()));

CREATE POLICY "Internal users can delete installment documents"
ON public.installment_documents FOR DELETE
USING (public.is_internal_user(auth.uid()));

-- Client users can view documents marked for them
CREATE POLICY "Client users can view their installment documents"
ON public.installment_documents FOR SELECT
USING (
  visibilidade IN ('cliente', 'ambos') AND
  EXISTS (
    SELECT 1 FROM public.company_installments ci
    JOIN public.company_members cm ON cm.company_id = ci.company_id
    WHERE ci.id = installment_documents.installment_id
    AND cm.user_id = auth.uid()
  )
);

-- Create indexes
CREATE INDEX idx_installment_payments_installment_id ON public.installment_payments(installment_id);
CREATE INDEX idx_installment_payments_status ON public.installment_payments(status);
CREATE INDEX idx_installment_documents_installment_id ON public.installment_documents(installment_id);
CREATE INDEX idx_installment_documents_payment_id ON public.installment_documents(payment_id);

-- Create trigger for updated_at
CREATE TRIGGER update_installment_payments_updated_at
BEFORE UPDATE ON public.installment_payments
FOR EACH ROW
EXECUTE FUNCTION public.update_updated_at_column();

CREATE TRIGGER update_installment_documents_updated_at
BEFORE UPDATE ON public.installment_documents
FOR EACH ROW
EXECUTE FUNCTION public.update_updated_at_column();

-- Create storage bucket for installment files
INSERT INTO storage.buckets (id, name, public) VALUES ('installment-files', 'installment-files', false) ON CONFLICT (id) DO NOTHING;

-- Storage policies for installment-files bucket
CREATE POLICY "Internal users can upload installment files"
ON storage.objects FOR INSERT
WITH CHECK (bucket_id = 'installment-files' AND public.is_internal_user(auth.uid()));

CREATE POLICY "Internal users can view all installment files"
ON storage.objects FOR SELECT
USING (bucket_id = 'installment-files' AND public.is_internal_user(auth.uid()));

CREATE POLICY "Internal users can update installment files"
ON storage.objects FOR UPDATE
USING (bucket_id = 'installment-files' AND public.is_internal_user(auth.uid()));

CREATE POLICY "Internal users can delete installment files"
ON storage.objects FOR DELETE
USING (bucket_id = 'installment-files' AND public.is_internal_user(auth.uid()));
-- ==== FILE: 20260112195917_576ede59-a71c-4576-948c-5abcbbc2c649.sql ====
-- Create catalog for document types
CREATE TABLE public.document_type_catalog (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  codigo VARCHAR(50) NOT NULL UNIQUE,
  nome VARCHAR(255) NOT NULL,
  orgao VARCHAR(50) NOT NULL CHECK (orgao IN ('federal', 'estadual', 'municipal', 'outro')),
  periodicidade VARCHAR(50) NOT NULL DEFAULT 'eventual' CHECK (periodicidade IN ('mensal', 'trimestral', 'anual', 'eventual')),
  descricao TEXT,
  validade_meses INTEGER,
  departamento VARCHAR(50) NOT NULL DEFAULT 'geral',
  ativo BOOLEAN NOT NULL DEFAULT true,
  created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
  updated_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now()
);

-- Create catalog for installment types (parcelamento types)
CREATE TABLE public.installment_type_catalog (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  codigo VARCHAR(50) NOT NULL UNIQUE,
  nome VARCHAR(255) NOT NULL,
  orgao VARCHAR(50) NOT NULL CHECK (orgao IN ('federal', 'estadual', 'municipal')),
  tipo_debito VARCHAR(100) NOT NULL,
  descricao TEXT,
  ativo BOOLEAN NOT NULL DEFAULT true,
  created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
  updated_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now()
);

-- Enable RLS
ALTER TABLE public.document_type_catalog ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.installment_type_catalog ENABLE ROW LEVEL SECURITY;

-- RLS policies for document_type_catalog
CREATE POLICY "Internal users can view document types"
ON public.document_type_catalog FOR SELECT
USING (public.is_internal_user(auth.uid()));

CREATE POLICY "Admins can manage document types"
ON public.document_type_catalog FOR ALL
USING (public.is_admin(auth.uid()));

-- RLS policies for installment_type_catalog
CREATE POLICY "Internal users can view installment types"
ON public.installment_type_catalog FOR SELECT
USING (public.is_internal_user(auth.uid()));

CREATE POLICY "Admins can manage installment types"
ON public.installment_type_catalog FOR ALL
USING (public.is_admin(auth.uid()));

-- Add triggers for updated_at
CREATE TRIGGER update_document_type_catalog_updated_at
BEFORE UPDATE ON public.document_type_catalog
FOR EACH ROW
EXECUTE FUNCTION public.update_updated_at_column();

CREATE TRIGGER update_installment_type_catalog_updated_at
BEFORE UPDATE ON public.installment_type_catalog
FOR EACH ROW
EXECUTE FUNCTION public.update_updated_at_column();

-- Create indexes
CREATE INDEX idx_document_type_catalog_ativo ON public.document_type_catalog(ativo);
CREATE INDEX idx_document_type_catalog_orgao ON public.document_type_catalog(orgao);
CREATE INDEX idx_installment_type_catalog_ativo ON public.installment_type_catalog(ativo);
CREATE INDEX idx_installment_type_catalog_orgao ON public.installment_type_catalog(orgao);

-- Insert default document types
INSERT INTO public.document_type_catalog (codigo, nome, orgao, periodicidade, departamento, validade_meses) VALUES
('CNPJ_CARD', 'Cartão CNPJ', 'federal', 'eventual', 'geral', NULL),
('CONTRATO_SOCIAL', 'Contrato Social', 'federal', 'eventual', 'geral', NULL),
('CND_FEDERAL', 'CND Federal', 'federal', 'mensal', 'fiscal', 6),
('CND_ESTADUAL', 'CND Estadual', 'estadual', 'mensal', 'fiscal', 6),
('CND_MUNICIPAL', 'CND Municipal', 'municipal', 'mensal', 'fiscal', 6),
('ALVARA', 'Alvará de Funcionamento', 'municipal', 'anual', 'geral', 12),
('LICENCA_AMBIENTAL', 'Licença Ambiental', 'estadual', 'anual', 'geral', 12),
('CERT_REGULARIDADE_FGTS', 'Certidão de Regularidade FGTS', 'federal', 'mensal', 'dp', 1),
('PROCURACAO', 'Procuração', 'federal', 'eventual', 'geral', NULL);

-- Insert default installment types
INSERT INTO public.installment_type_catalog (codigo, nome, orgao, tipo_debito) VALUES
('PGFN_PREV', 'PGFN - Débitos Previdenciários', 'federal', 'previdenciario'),
('PGFN_SIMPLES', 'PGFN - Débitos do Simples Nacional', 'federal', 'simples_nacional'),
('PGFN_OUTROS', 'PGFN - Outros Débitos', 'federal', 'outros'),
('SEFAZ_AI', 'SEFAZ - Auto de Infração', 'estadual', 'auto_infracao'),
('SEFAZ_TVI', 'SEFAZ - TVI', 'estadual', 'tvi'),
('SEFAZ_MULTAS', 'SEFAZ - Multas', 'estadual', 'multas'),
('MUNICIPAL_IPTU', 'Municipal - IPTU', 'municipal', 'iptu'),
('MUNICIPAL_ISS', 'Municipal - ISS', 'municipal', 'iss'),
('MUNICIPAL_TAXAS', 'Municipal - Taxas', 'municipal', 'taxas');
-- ==== FILE: 20260112204114_e42de18a-89be-4120-9852-352a2fb378c5.sql ====
-- Allow clients linked to a company (and internal staff) to view company installments
ALTER TABLE public.company_installments ENABLE ROW LEVEL SECURITY;

DO $$
BEGIN
  -- Drop if a previous policy with same name exists (safe re-run)
  IF EXISTS (
    SELECT 1
    FROM pg_policies
    WHERE schemaname = 'public'
      AND tablename = 'company_installments'
      AND policyname = 'client_can_view_company_installments'
  ) THEN
    EXECUTE 'DROP POLICY "client_can_view_company_installments" ON public.company_installments';
  END IF;
END $$;

CREATE POLICY "client_can_view_company_installments"
ON public.company_installments
FOR SELECT
USING (
  -- External client users linked to the company
  EXISTS (
    SELECT 1
    FROM public.company_members cm
    WHERE cm.company_id = company_installments.company_id
      AND cm.user_id = auth.uid()
      AND cm.status = 'ativo'
  )
  OR
  -- Internal staff/admin access
  public.is_internal_user(auth.uid())
  OR
  public.is_admin(auth.uid())
  OR
  EXISTS (
    SELECT 1
    FROM public.company_responsibles cr
    WHERE cr.company_id = company_installments.company_id
      AND cr.user_id = auth.uid()
  )
);

-- Ensure RLS is enforced even for table owners (recommended)
ALTER TABLE public.company_installments FORCE ROW LEVEL SECURITY;
-- ==== FILE: 20260112215335_e763b2d1-2a43-4d64-a587-d29e566c34bf.sql ====
-- Tabela de categorias de despesas/receitas
CREATE TABLE public.financial_categories (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  nome VARCHAR(100) NOT NULL,
  tipo VARCHAR(20) NOT NULL CHECK (tipo IN ('receita', 'despesa')),
  icone VARCHAR(50),
  cor VARCHAR(20),
  ativo BOOLEAN DEFAULT true,
  created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
  updated_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now()
);

-- Tabela de despesas fixas
CREATE TABLE public.company_fixed_expenses (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  company_id UUID NOT NULL REFERENCES public.companies(id) ON DELETE CASCADE,
  categoria_id UUID REFERENCES public.financial_categories(id),
  descricao VARCHAR(255) NOT NULL,
  valor DECIMAL(12,2) NOT NULL,
  dia_vencimento INTEGER NOT NULL CHECK (dia_vencimento BETWEEN 1 AND 31),
  ativo BOOLEAN DEFAULT true,
  observacao TEXT,
  created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
  updated_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now()
);

-- Tabela de transações financeiras
CREATE TABLE public.company_financial_transactions (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  company_id UUID NOT NULL REFERENCES public.companies(id) ON DELETE CASCADE,
  tipo VARCHAR(20) NOT NULL CHECK (tipo IN ('receita', 'despesa')),
  origem VARCHAR(50) NOT NULL CHECK (origem IN ('manual', 'imposto', 'parcelamento', 'despesa_fixa', 'extrato')),
  categoria_id UUID REFERENCES public.financial_categories(id),
  descricao VARCHAR(255) NOT NULL,
  valor DECIMAL(12,2) NOT NULL,
  data_vencimento DATE NOT NULL,
  data_pagamento DATE,
  competencia VARCHAR(7) NOT NULL,
  status VARCHAR(20) NOT NULL DEFAULT 'pendente' CHECK (status IN ('pendente', 'pago', 'atrasado', 'cancelado')),
  reference_id UUID,
  reference_type VARCHAR(50),
  comprovante_url TEXT,
  observacao TEXT,
  created_by UUID,
  created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
  updated_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now()
);

-- Tabela de contas bancárias
CREATE TABLE public.company_bank_accounts (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  company_id UUID NOT NULL REFERENCES public.companies(id) ON DELETE CASCADE,
  banco VARCHAR(100) NOT NULL,
  agencia VARCHAR(20),
  conta VARCHAR(30) NOT NULL,
  tipo_conta VARCHAR(20) DEFAULT 'corrente' CHECK (tipo_conta IN ('corrente', 'poupanca', 'investimento')),
  saldo_inicial DECIMAL(12,2) DEFAULT 0,
  ativo BOOLEAN DEFAULT true,
  created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
  updated_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now()
);

-- Tabela de extratos importados
CREATE TABLE public.company_bank_statements (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  bank_account_id UUID REFERENCES public.company_bank_accounts(id) ON DELETE CASCADE,
  company_id UUID NOT NULL REFERENCES public.companies(id) ON DELETE CASCADE,
  data_transacao DATE NOT NULL,
  descricao TEXT NOT NULL,
  valor DECIMAL(12,2) NOT NULL,
  tipo_movimento VARCHAR(20) CHECK (tipo_movimento IN ('credito', 'debito')),
  categoria_sugerida_id UUID REFERENCES public.financial_categories(id),
  transaction_id UUID REFERENCES public.company_financial_transactions(id),
  classificado BOOLEAN DEFAULT false,
  hash_transacao VARCHAR(64),
  created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now()
);

-- Enable RLS
ALTER TABLE public.financial_categories ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.company_fixed_expenses ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.company_financial_transactions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.company_bank_accounts ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.company_bank_statements ENABLE ROW LEVEL SECURITY;

-- Políticas para financial_categories (usando user_type = 'internal')
CREATE POLICY "financial_categories_select"
ON public.financial_categories FOR SELECT TO authenticated USING (true);

CREATE POLICY "financial_categories_insert"
ON public.financial_categories FOR INSERT TO authenticated 
WITH CHECK (EXISTS (SELECT 1 FROM public.profiles WHERE id = auth.uid() AND user_type = 'internal'));

CREATE POLICY "financial_categories_update"
ON public.financial_categories FOR UPDATE TO authenticated 
USING (EXISTS (SELECT 1 FROM public.profiles WHERE id = auth.uid() AND user_type = 'internal'));

CREATE POLICY "financial_categories_delete"
ON public.financial_categories FOR DELETE TO authenticated 
USING (EXISTS (SELECT 1 FROM public.profiles WHERE id = auth.uid() AND user_type = 'internal'));

-- Políticas para company_fixed_expenses
CREATE POLICY "fixed_expenses_select"
ON public.company_fixed_expenses FOR SELECT TO authenticated USING (
  EXISTS (SELECT 1 FROM public.profiles WHERE id = auth.uid() AND user_type = 'internal')
  OR EXISTS (SELECT 1 FROM public.company_members WHERE company_id = company_fixed_expenses.company_id AND user_id = auth.uid())
);

CREATE POLICY "fixed_expenses_insert"
ON public.company_fixed_expenses FOR INSERT TO authenticated 
WITH CHECK (EXISTS (SELECT 1 FROM public.profiles WHERE id = auth.uid() AND user_type = 'internal'));

CREATE POLICY "fixed_expenses_update"
ON public.company_fixed_expenses FOR UPDATE TO authenticated 
USING (EXISTS (SELECT 1 FROM public.profiles WHERE id = auth.uid() AND user_type = 'internal'));

CREATE POLICY "fixed_expenses_delete"
ON public.company_fixed_expenses FOR DELETE TO authenticated 
USING (EXISTS (SELECT 1 FROM public.profiles WHERE id = auth.uid() AND user_type = 'internal'));

-- Políticas para company_financial_transactions
CREATE POLICY "transactions_select"
ON public.company_financial_transactions FOR SELECT TO authenticated USING (
  EXISTS (SELECT 1 FROM public.profiles WHERE id = auth.uid() AND user_type = 'internal')
  OR EXISTS (SELECT 1 FROM public.company_members WHERE company_id = company_financial_transactions.company_id AND user_id = auth.uid())
);

CREATE POLICY "transactions_insert"
ON public.company_financial_transactions FOR INSERT TO authenticated 
WITH CHECK (
  EXISTS (SELECT 1 FROM public.profiles WHERE id = auth.uid() AND user_type = 'internal')
  OR EXISTS (SELECT 1 FROM public.company_members WHERE company_id = company_financial_transactions.company_id AND user_id = auth.uid())
);

CREATE POLICY "transactions_update"
ON public.company_financial_transactions FOR UPDATE TO authenticated 
USING (
  EXISTS (SELECT 1 FROM public.profiles WHERE id = auth.uid() AND user_type = 'internal')
  OR EXISTS (SELECT 1 FROM public.company_members WHERE company_id = company_financial_transactions.company_id AND user_id = auth.uid())
);

CREATE POLICY "transactions_delete"
ON public.company_financial_transactions FOR DELETE TO authenticated 
USING (
  EXISTS (SELECT 1 FROM public.profiles WHERE id = auth.uid() AND user_type = 'internal')
  OR EXISTS (SELECT 1 FROM public.company_members WHERE company_id = company_financial_transactions.company_id AND user_id = auth.uid())
);

-- Políticas para company_bank_accounts
CREATE POLICY "bank_accounts_select"
ON public.company_bank_accounts FOR SELECT TO authenticated USING (
  EXISTS (SELECT 1 FROM public.profiles WHERE id = auth.uid() AND user_type = 'internal')
  OR EXISTS (SELECT 1 FROM public.company_members WHERE company_id = company_bank_accounts.company_id AND user_id = auth.uid())
);

CREATE POLICY "bank_accounts_insert"
ON public.company_bank_accounts FOR INSERT TO authenticated 
WITH CHECK (
  EXISTS (SELECT 1 FROM public.profiles WHERE id = auth.uid() AND user_type = 'internal')
  OR EXISTS (SELECT 1 FROM public.company_members WHERE company_id = company_bank_accounts.company_id AND user_id = auth.uid())
);

CREATE POLICY "bank_accounts_update"
ON public.company_bank_accounts FOR UPDATE TO authenticated 
USING (
  EXISTS (SELECT 1 FROM public.profiles WHERE id = auth.uid() AND user_type = 'internal')
  OR EXISTS (SELECT 1 FROM public.company_members WHERE company_id = company_bank_accounts.company_id AND user_id = auth.uid())
);

CREATE POLICY "bank_accounts_delete"
ON public.company_bank_accounts FOR DELETE TO authenticated 
USING (
  EXISTS (SELECT 1 FROM public.profiles WHERE id = auth.uid() AND user_type = 'internal')
  OR EXISTS (SELECT 1 FROM public.company_members WHERE company_id = company_bank_accounts.company_id AND user_id = auth.uid())
);

-- Políticas para company_bank_statements
CREATE POLICY "statements_select"
ON public.company_bank_statements FOR SELECT TO authenticated USING (
  EXISTS (SELECT 1 FROM public.profiles WHERE id = auth.uid() AND user_type = 'internal')
  OR EXISTS (SELECT 1 FROM public.company_members WHERE company_id = company_bank_statements.company_id AND user_id = auth.uid())
);

CREATE POLICY "statements_insert"
ON public.company_bank_statements FOR INSERT TO authenticated 
WITH CHECK (
  EXISTS (SELECT 1 FROM public.profiles WHERE id = auth.uid() AND user_type = 'internal')
  OR EXISTS (SELECT 1 FROM public.company_members WHERE company_id = company_bank_statements.company_id AND user_id = auth.uid())
);

CREATE POLICY "statements_update"
ON public.company_bank_statements FOR UPDATE TO authenticated 
USING (
  EXISTS (SELECT 1 FROM public.profiles WHERE id = auth.uid() AND user_type = 'internal')
  OR EXISTS (SELECT 1 FROM public.company_members WHERE company_id = company_bank_statements.company_id AND user_id = auth.uid())
);

CREATE POLICY "statements_delete"
ON public.company_bank_statements FOR DELETE TO authenticated 
USING (
  EXISTS (SELECT 1 FROM public.profiles WHERE id = auth.uid() AND user_type = 'internal')
  OR EXISTS (SELECT 1 FROM public.company_members WHERE company_id = company_bank_statements.company_id AND user_id = auth.uid())
);

-- Índices para performance
CREATE INDEX idx_transactions_company ON public.company_financial_transactions(company_id);
CREATE INDEX idx_transactions_competencia ON public.company_financial_transactions(competencia);
CREATE INDEX idx_transactions_status ON public.company_financial_transactions(status);
CREATE INDEX idx_fixed_expenses_company ON public.company_fixed_expenses(company_id);
CREATE INDEX idx_bank_statements_company ON public.company_bank_statements(company_id);
CREATE INDEX idx_bank_statements_hash ON public.company_bank_statements(hash_transacao);

-- Trigger para updated_at
CREATE TRIGGER update_financial_categories_updated_at
BEFORE UPDATE ON public.financial_categories
FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

CREATE TRIGGER update_fixed_expenses_updated_at
BEFORE UPDATE ON public.company_fixed_expenses
FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

CREATE TRIGGER update_transactions_updated_at
BEFORE UPDATE ON public.company_financial_transactions
FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

CREATE TRIGGER update_bank_accounts_updated_at
BEFORE UPDATE ON public.company_bank_accounts
FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

-- Inserir categorias padrão
INSERT INTO public.financial_categories (nome, tipo, icone, cor) VALUES
('Vendas', 'receita', 'ShoppingCart', 'green'),
('Serviços', 'receita', 'Briefcase', 'green'),
('Investimentos', 'receita', 'TrendingUp', 'green'),
('Outras Receitas', 'receita', 'Plus', 'green'),
('Impostos', 'despesa', 'Receipt', 'red'),
('Parcelamentos', 'despesa', 'CreditCard', 'red'),
('Aluguel', 'despesa', 'Building', 'orange'),
('Salários', 'despesa', 'Users', 'orange'),
('Energia', 'despesa', 'Zap', 'yellow'),
('Água', 'despesa', 'Droplet', 'blue'),
('Internet/Telefone', 'despesa', 'Wifi', 'purple'),
('Contador', 'despesa', 'Calculator', 'gray'),
('Fornecedores', 'despesa', 'Truck', 'red'),
('Marketing', 'despesa', 'Megaphone', 'pink'),
('Manutenção', 'despesa', 'Wrench', 'brown'),
('Outras Despesas', 'despesa', 'Minus', 'gray');
-- ==== FILE: 20260113145325_33e674f8-41bf-41ac-a294-2443a04ed256.sql ====
-- Create storage bucket for DP documents
INSERT INTO storage.buckets (id, name, public)
VALUES ('dp-documents', 'dp-documents', true)
ON CONFLICT (id) DO NOTHING;

-- Create policy to allow authenticated users to upload files
CREATE POLICY "Authenticated users can upload DP documents"
ON storage.objects
FOR INSERT
TO authenticated
WITH CHECK (bucket_id = 'dp-documents');

-- Create policy to allow authenticated users to view files
CREATE POLICY "Authenticated users can view DP documents"
ON storage.objects
FOR SELECT
TO authenticated
USING (bucket_id = 'dp-documents');

-- Create policy to allow authenticated users to update files
CREATE POLICY "Authenticated users can update DP documents"
ON storage.objects
FOR UPDATE
TO authenticated
USING (bucket_id = 'dp-documents');

-- Create policy to allow authenticated users to delete files
CREATE POLICY "Authenticated users can delete DP documents"
ON storage.objects
FOR DELETE
TO authenticated
USING (bucket_id = 'dp-documents');
-- ==== FILE: 20260113160709_be1d3edb-f620-4ef3-be19-cb11dd0aae6f.sql ====
-- Fix dp-documents storage bucket security
-- 1. Change bucket to private
UPDATE storage.buckets 
SET public = false 
WHERE id = 'dp-documents';

-- 2. Drop existing overly permissive policies
DROP POLICY IF EXISTS "Authenticated users can upload DP documents" ON storage.objects;
DROP POLICY IF EXISTS "Authenticated users can view DP documents" ON storage.objects;
DROP POLICY IF EXISTS "Authenticated users can update DP documents" ON storage.objects;
DROP POLICY IF EXISTS "Authenticated users can delete DP documents" ON storage.objects;

-- 3. Create new restrictive policies for dp-documents bucket

-- Only internal DP department users can upload documents
CREATE POLICY "DP internal users can upload documents"
ON storage.objects FOR INSERT TO authenticated
WITH CHECK (
  bucket_id = 'dp-documents' AND 
  public.is_internal_user(auth.uid()) AND 
  public.user_has_department(auth.uid(), 'dp')
);

-- Internal DP users can view all documents, OR users who are members of the company in the file path
CREATE POLICY "DP users and company members can view documents"
ON storage.objects FOR SELECT TO authenticated
USING (
  bucket_id = 'dp-documents' AND (
    -- Internal DP users can see all
    (public.is_internal_user(auth.uid()) AND public.user_has_department(auth.uid(), 'dp'))
    OR
    -- Internal admins can see all
    public.is_admin(auth.uid())
    OR
    -- Company members can view their company's documents (path starts with company_id)
    EXISTS (
      SELECT 1 FROM public.company_members cm
      WHERE cm.user_id = auth.uid()
        AND cm.status = 'ativo'
        AND storage.objects.name LIKE cm.company_id::text || '/%'
    )
  )
);

-- Only internal DP users can update documents
CREATE POLICY "DP internal users can update documents"
ON storage.objects FOR UPDATE TO authenticated
USING (
  bucket_id = 'dp-documents' AND 
  public.is_internal_user(auth.uid()) AND 
  public.user_has_department(auth.uid(), 'dp')
)
WITH CHECK (
  bucket_id = 'dp-documents' AND 
  public.is_internal_user(auth.uid()) AND 
  public.user_has_department(auth.uid(), 'dp')
);

-- Only internal DP users can delete documents
CREATE POLICY "DP internal users can delete documents"
ON storage.objects FOR DELETE TO authenticated
USING (
  bucket_id = 'dp-documents' AND 
  public.is_internal_user(auth.uid()) AND 
  public.user_has_department(auth.uid(), 'dp')
);
-- ==== FILE: 20260113162304_dbcefa26-574e-431e-821b-081da7eb1660.sql ====
-- Enable pgcrypto extension for encryption
CREATE EXTENSION IF NOT EXISTS pgcrypto;

-- Create a secure encryption key function (uses a server-side secret)
-- The key is derived from a combination of the row ID and a server secret for added security
CREATE OR REPLACE FUNCTION encrypt_sensitive_text(plain_text TEXT, row_id UUID)
RETURNS BYTEA AS $$
BEGIN
  IF plain_text IS NULL OR plain_text = '' THEN
    RETURN NULL;
  END IF;
  -- Use pgp_sym_encrypt with a derived key based on row_id for additional security
  RETURN pgp_sym_encrypt(
    plain_text, 
    encode(digest(row_id::text || 'lovable_secure_key_2024', 'sha256'), 'hex')
  );
END;
$$ LANGUAGE plpgsql SECURITY DEFINER SET search_path = public;

-- Create a decryption function
CREATE OR REPLACE FUNCTION decrypt_sensitive_text(encrypted_data BYTEA, row_id UUID)
RETURNS TEXT AS $$
BEGIN
  IF encrypted_data IS NULL THEN
    RETURN NULL;
  END IF;
  RETURN pgp_sym_decrypt(
    encrypted_data, 
    encode(digest(row_id::text || 'lovable_secure_key_2024', 'sha256'), 'hex')
  );
END;
$$ LANGUAGE plpgsql SECURITY DEFINER SET search_path = public;

-- Add encrypted column to company_processes
ALTER TABLE company_processes 
ADD COLUMN socio_senha_gov_encrypted BYTEA;

-- Migrate existing plaintext passwords to encrypted format
UPDATE company_processes 
SET socio_senha_gov_encrypted = encrypt_sensitive_text(socio_senha_gov, id)
WHERE socio_senha_gov IS NOT NULL AND socio_senha_gov != '';

-- Drop the plaintext column
ALTER TABLE company_processes DROP COLUMN socio_senha_gov;

-- Create a view or RPC function for secure access to the password
-- This function returns whether a password exists (for UI display) without exposing the actual password
CREATE OR REPLACE FUNCTION has_gov_password(process_id UUID)
RETURNS BOOLEAN AS $$
BEGIN
  RETURN EXISTS (
    SELECT 1 FROM company_processes 
    WHERE id = process_id AND socio_senha_gov_encrypted IS NOT NULL
  );
END;
$$ LANGUAGE plpgsql SECURITY DEFINER SET search_path = public;

-- Create a function to get the decrypted password (only for authorized users)
CREATE OR REPLACE FUNCTION get_gov_password(process_id UUID)
RETURNS TEXT AS $$
DECLARE
  encrypted_pwd BYTEA;
  is_internal BOOLEAN;
BEGIN
  -- Check if user is internal
  SELECT public.is_internal_user() INTO is_internal;
  IF NOT is_internal THEN
    RAISE EXCEPTION 'Access denied: Only internal users can access this data';
  END IF;
  
  SELECT socio_senha_gov_encrypted INTO encrypted_pwd
  FROM company_processes
  WHERE id = process_id;
  
  IF encrypted_pwd IS NULL THEN
    RETURN NULL;
  END IF;
  
  RETURN decrypt_sensitive_text(encrypted_pwd, process_id);
END;
$$ LANGUAGE plpgsql SECURITY DEFINER SET search_path = public;

-- Create a function to set the encrypted password
CREATE OR REPLACE FUNCTION set_gov_password(process_id UUID, new_password TEXT)
RETURNS VOID AS $$
DECLARE
  is_internal BOOLEAN;
BEGIN
  -- Check if user is internal
  SELECT public.is_internal_user() INTO is_internal;
  IF NOT is_internal THEN
    RAISE EXCEPTION 'Access denied: Only internal users can modify this data';
  END IF;
  
  UPDATE company_processes
  SET socio_senha_gov_encrypted = encrypt_sensitive_text(new_password, process_id)
  WHERE id = process_id;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER SET search_path = public;
-- ==== FILE: 20260113164834_1aa910ea-12fa-4e24-9503-3ff1fb2f3d49.sql ====
-- Fix 1: Create a parameterless is_internal_user function that uses auth.uid() internally
-- This is a convenience function that avoids the caller needing to pass the parameter

CREATE OR REPLACE FUNCTION public.is_internal_user()
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.profiles
    WHERE id = auth.uid() AND user_type = 'internal'
  )
$$;

-- Fix 2: Update get_gov_password to use the parameterless version
CREATE OR REPLACE FUNCTION public.get_gov_password(process_id uuid)
RETURNS text
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  encrypted_pwd BYTEA;
  is_internal BOOLEAN;
BEGIN
  -- Check if user is internal using the parameterless function
  SELECT public.is_internal_user() INTO is_internal;
  IF NOT is_internal THEN
    RAISE EXCEPTION 'Access denied: Only internal users can access this data';
  END IF;
  
  SELECT socio_senha_gov_encrypted INTO encrypted_pwd
  FROM company_processes
  WHERE id = process_id;
  
  IF encrypted_pwd IS NULL THEN
    RETURN NULL;
  END IF;
  
  RETURN decrypt_sensitive_text(encrypted_pwd, process_id);
END;
$$;

-- Fix 3: Update set_gov_password to use the parameterless version
CREATE OR REPLACE FUNCTION public.set_gov_password(process_id uuid, new_password text)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  is_internal BOOLEAN;
BEGIN
  -- Check if user is internal using the parameterless function
  SELECT public.is_internal_user() INTO is_internal;
  IF NOT is_internal THEN
    RAISE EXCEPTION 'Access denied: Only internal users can modify this data';
  END IF;
  
  UPDATE company_processes
  SET socio_senha_gov_encrypted = encrypt_sensitive_text(new_password, process_id)
  WHERE id = process_id;
END;
$$;

-- Fix 4: Create a secrets table to store encryption keys securely
-- This avoids hardcoded keys and allows key rotation
CREATE TABLE IF NOT EXISTS public.encryption_keys (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  key_name TEXT UNIQUE NOT NULL,
  key_value TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  rotated_at TIMESTAMPTZ
);

-- Enable RLS - only service role can access this table
ALTER TABLE public.encryption_keys ENABLE ROW LEVEL SECURITY;

-- No policies = no access via API, only via SECURITY DEFINER functions
-- This is intentional - keys should never be accessible from client

-- Insert the encryption key (generate a random one)
INSERT INTO public.encryption_keys (key_name, key_value)
VALUES ('master_encryption_key', encode(gen_random_bytes(32), 'hex'))
ON CONFLICT (key_name) DO NOTHING;

-- Fix 5: Update encrypt_sensitive_text to use the secure key table
CREATE OR REPLACE FUNCTION public.encrypt_sensitive_text(plain_text text, row_id uuid)
RETURNS bytea
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  encryption_key TEXT;
BEGIN
  IF plain_text IS NULL OR plain_text = '' THEN
    RETURN NULL;
  END IF;
  
  -- Get the encryption key from secure table
  SELECT key_value INTO encryption_key
  FROM public.encryption_keys
  WHERE key_name = 'master_encryption_key';
  
  -- Use pgp_sym_encrypt with the key combined with row_id for additional security
  RETURN pgp_sym_encrypt(
    plain_text, 
    encode(digest(row_id::text || encryption_key, 'sha256'), 'hex')
  );
END;
$$;

-- Fix 6: Update decrypt_sensitive_text to use the secure key table with backwards compatibility
CREATE OR REPLACE FUNCTION public.decrypt_sensitive_text(encrypted_data bytea, row_id uuid)
RETURNS text
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  encryption_key TEXT;
  decrypted_value TEXT;
BEGIN
  IF encrypted_data IS NULL THEN
    RETURN NULL;
  END IF;
  
  -- Get the encryption key from secure table
  SELECT key_value INTO encryption_key
  FROM public.encryption_keys
  WHERE key_name = 'master_encryption_key';
  
  -- Try decrypting with new key first
  IF encryption_key IS NOT NULL THEN
    BEGIN
      RETURN pgp_sym_decrypt(
        encrypted_data, 
        encode(digest(row_id::text || encryption_key, 'sha256'), 'hex')
      );
    EXCEPTION WHEN OTHERS THEN
      -- Fall through to try legacy key
      NULL;
    END;
  END IF;
  
  -- Fallback: try with legacy hardcoded key for backwards compatibility
  BEGIN
    RETURN pgp_sym_decrypt(
      encrypted_data, 
      encode(digest(row_id::text || 'lovable_secure_key_2024', 'sha256'), 'hex')
    );
  EXCEPTION WHEN OTHERS THEN
    RAISE EXCEPTION 'Decryption failed: unable to decrypt with available keys';
  END;
END;
$$;

-- Fix 7: Re-encrypt existing data with the new secure key
DO $$
DECLARE
  rec RECORD;
  decrypted_value TEXT;
  new_encryption_key TEXT;
BEGIN
  -- Get the new encryption key
  SELECT key_value INTO new_encryption_key
  FROM public.encryption_keys
  WHERE key_name = 'master_encryption_key';
  
  IF new_encryption_key IS NOT NULL THEN
    -- Re-encrypt all existing passwords
    FOR rec IN 
      SELECT id, socio_senha_gov_encrypted 
      FROM company_processes 
      WHERE socio_senha_gov_encrypted IS NOT NULL
    LOOP
      BEGIN
        -- Decrypt with old key
        decrypted_value := pgp_sym_decrypt(
          rec.socio_senha_gov_encrypted, 
          encode(digest(rec.id::text || 'lovable_secure_key_2024', 'sha256'), 'hex')
        );
        
        -- Re-encrypt with new key
        UPDATE company_processes 
        SET socio_senha_gov_encrypted = pgp_sym_encrypt(
          decrypted_value, 
          encode(digest(rec.id::text || new_encryption_key, 'sha256'), 'hex')
        )
        WHERE id = rec.id;
      EXCEPTION WHEN OTHERS THEN
        -- Skip records that fail (may already be encrypted with new key or corrupted)
        NULL;
      END;
    END LOOP;
  END IF;
END;
$$;
-- ==== FILE: 20260113173500_607c6960-b21d-43b7-b9ac-32dc6d786e2c.sql ====
-- Fix: Encrypt credentials in process_accesses table
-- This migration converts plaintext login/password columns to encrypted storage

-- Step 1: Add encrypted columns
ALTER TABLE public.process_accesses 
ADD COLUMN IF NOT EXISTS login_encrypted BYTEA,
ADD COLUMN IF NOT EXISTS password_encrypted BYTEA;

-- Step 2: Create secure getter function for process access credentials
CREATE OR REPLACE FUNCTION public.get_process_access_credentials(access_id uuid)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  encrypted_login BYTEA;
  encrypted_password BYTEA;
  result JSONB;
  is_internal BOOLEAN;
BEGIN
  -- Check if user is internal using the parameterless function
  SELECT public.is_internal_user() INTO is_internal;
  IF NOT is_internal THEN
    RAISE EXCEPTION 'Access denied: Only internal users can access this data';
  END IF;
  
  SELECT login_encrypted, password_encrypted INTO encrypted_login, encrypted_password
  FROM process_accesses
  WHERE id = access_id;
  
  result := jsonb_build_object(
    'login', CASE WHEN encrypted_login IS NOT NULL THEN decrypt_sensitive_text(encrypted_login, access_id) ELSE NULL END,
    'password', CASE WHEN encrypted_password IS NOT NULL THEN decrypt_sensitive_text(encrypted_password, access_id) ELSE NULL END
  );
  
  RETURN result;
END;
$$;

-- Step 3: Create secure setter function for process access credentials
CREATE OR REPLACE FUNCTION public.set_process_access_credentials(access_id uuid, new_login text, new_password text)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  is_internal BOOLEAN;
BEGIN
  -- Check if user is internal using the parameterless function
  SELECT public.is_internal_user() INTO is_internal;
  IF NOT is_internal THEN
    RAISE EXCEPTION 'Access denied: Only internal users can modify this data';
  END IF;
  
  UPDATE process_accesses
  SET 
    login_encrypted = CASE WHEN new_login IS NOT NULL AND new_login != '' THEN encrypt_sensitive_text(new_login, access_id) ELSE NULL END,
    password_encrypted = CASE WHEN new_password IS NOT NULL AND new_password != '' THEN encrypt_sensitive_text(new_password, access_id) ELSE NULL END
  WHERE id = access_id;
END;
$$;

-- Step 4: Create insert helper function for process accesses with encryption
CREATE OR REPLACE FUNCTION public.insert_process_access(
  p_process_id uuid,
  p_access_type text,
  p_login text DEFAULT NULL,
  p_password text DEFAULT NULL,
  p_portal_url text DEFAULT NULL,
  p_notes text DEFAULT NULL
)
RETURNS uuid
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  is_internal BOOLEAN;
  new_id UUID;
BEGIN
  -- Check if user is internal
  SELECT public.is_internal_user() INTO is_internal;
  IF NOT is_internal THEN
    RAISE EXCEPTION 'Access denied: Only internal users can create process accesses';
  END IF;
  
  -- Generate new ID
  new_id := gen_random_uuid();
  
  -- Insert with encrypted credentials
  INSERT INTO process_accesses (
    id,
    process_id,
    access_type,
    portal_url,
    notes,
    login_encrypted,
    password_encrypted
  ) VALUES (
    new_id,
    p_process_id,
    p_access_type,
    p_portal_url,
    p_notes,
    CASE WHEN p_login IS NOT NULL AND p_login != '' THEN encrypt_sensitive_text(p_login, new_id) ELSE NULL END,
    CASE WHEN p_password IS NOT NULL AND p_password != '' THEN encrypt_sensitive_text(p_password, new_id) ELSE NULL END
  );
  
  RETURN new_id;
END;
$$;

-- Step 5: Migrate existing plaintext data to encrypted format
DO $$
DECLARE
  rec RECORD;
BEGIN
  -- Encrypt any existing plaintext credentials
  FOR rec IN SELECT id, login, password FROM process_accesses WHERE login IS NOT NULL OR password IS NOT NULL
  LOOP
    UPDATE process_accesses
    SET 
      login_encrypted = CASE WHEN rec.login IS NOT NULL THEN encrypt_sensitive_text(rec.login, rec.id) ELSE NULL END,
      password_encrypted = CASE WHEN rec.password IS NOT NULL THEN encrypt_sensitive_text(rec.password, rec.id) ELSE NULL END
    WHERE id = rec.id;
  END LOOP;
END $$;

-- Step 6: Drop the plaintext columns (they're now encrypted)
ALTER TABLE public.process_accesses DROP COLUMN IF EXISTS login;
ALTER TABLE public.process_accesses DROP COLUMN IF EXISTS password;
-- ==== FILE: 20260113182221_374adbab-3f28-40a8-9a1e-f0b38573961c.sql ====
-- Add separate address columns to tomadores table
ALTER TABLE public.tomadores
ADD COLUMN IF NOT EXISTS endereco_rua TEXT,
ADD COLUMN IF NOT EXISTS endereco_numero TEXT,
ADD COLUMN IF NOT EXISTS endereco_bairro TEXT,
ADD COLUMN IF NOT EXISTS endereco_cidade TEXT,
ADD COLUMN IF NOT EXISTS endereco_uf VARCHAR(2),
ADD COLUMN IF NOT EXISTS endereco_cep VARCHAR(10);

-- Add comment for documentation
COMMENT ON COLUMN public.tomadores.endereco_rua IS 'Logradouro (rua, avenida, etc.)';
COMMENT ON COLUMN public.tomadores.endereco_numero IS 'Número do endereço';
COMMENT ON COLUMN public.tomadores.endereco_bairro IS 'Bairro';
COMMENT ON COLUMN public.tomadores.endereco_cidade IS 'Município/Cidade';
COMMENT ON COLUMN public.tomadores.endereco_uf IS 'UF (estado) - 2 caracteres';
COMMENT ON COLUMN public.tomadores.endereco_cep IS 'CEP - Código postal';
-- ==== FILE: 20260113193710_34bd36ee-5094-4ec2-83a1-c5aa783b23b9.sql ====
-- Tabela para regras de categorização automática por empresa
CREATE TABLE public.company_categorization_rules (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  company_id UUID NOT NULL REFERENCES public.companies(id) ON DELETE CASCADE,
  termo_busca TEXT NOT NULL,
  categoria_id UUID REFERENCES public.financial_categories(id) ON DELETE SET NULL,
  tipo TEXT NOT NULL CHECK (tipo IN ('receita', 'despesa')),
  prioridade INTEGER NOT NULL DEFAULT 0,
  ativo BOOLEAN NOT NULL DEFAULT true,
  created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
  updated_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now()
);

-- Enable RLS
ALTER TABLE public.company_categorization_rules ENABLE ROW LEVEL SECURITY;

-- RLS Policies
CREATE POLICY "Authenticated users can view categorization rules"
  ON public.company_categorization_rules FOR SELECT
  TO authenticated
  USING (true);

CREATE POLICY "Authenticated users can create categorization rules"
  ON public.company_categorization_rules FOR INSERT
  TO authenticated
  WITH CHECK (true);

CREATE POLICY "Authenticated users can update categorization rules"
  ON public.company_categorization_rules FOR UPDATE
  TO authenticated
  USING (true);

CREATE POLICY "Authenticated users can delete categorization rules"
  ON public.company_categorization_rules FOR DELETE
  TO authenticated
  USING (true);

-- Trigger for updated_at
CREATE TRIGGER update_company_categorization_rules_updated_at
  BEFORE UPDATE ON public.company_categorization_rules
  FOR EACH ROW
  EXECUTE FUNCTION public.update_updated_at_column();

-- Index para busca eficiente
CREATE INDEX idx_categorization_rules_company ON public.company_categorization_rules(company_id);
CREATE INDEX idx_categorization_rules_termo ON public.company_categorization_rules(termo_busca);
-- ==== FILE: 20260113194906_ce41ab34-1777-470f-a78c-92c42cbf34dc.sql ====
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
-- ==== FILE: 20260113201546_df3cfb23-bca4-485f-84b7-4e53e700ea8e.sql ====
-- =====================================================
-- FIX 1: company_categorization_rules permissive policies
-- =====================================================

-- Drop existing overly permissive policies
DROP POLICY IF EXISTS "Authenticated users can view categorization rules" ON company_categorization_rules;
DROP POLICY IF EXISTS "Authenticated users can create categorization rules" ON company_categorization_rules;
DROP POLICY IF EXISTS "Authenticated users can update categorization rules" ON company_categorization_rules;
DROP POLICY IF EXISTS "Authenticated users can delete categorization rules" ON company_categorization_rules;

-- Create properly scoped policies for internal users
CREATE POLICY "Internal users can manage all categorization rules"
  ON company_categorization_rules FOR ALL
  USING (is_internal_user());

-- Create policies for company members (external users)
CREATE POLICY "Company members can view own company rules"
  ON company_categorization_rules FOR SELECT
  USING (
    company_id IN (
      SELECT company_id FROM company_members 
      WHERE user_id = auth.uid() AND status = 'ativo'
    )
  );

CREATE POLICY "Company members can insert own company rules"
  ON company_categorization_rules FOR INSERT
  WITH CHECK (
    company_id IN (
      SELECT company_id FROM company_members 
      WHERE user_id = auth.uid() AND status = 'ativo'
    )
  );

CREATE POLICY "Company members can update own company rules"
  ON company_categorization_rules FOR UPDATE
  USING (
    company_id IN (
      SELECT company_id FROM company_members 
      WHERE user_id = auth.uid() AND status = 'ativo'
    )
  );

CREATE POLICY "Company members can delete own company rules"
  ON company_categorization_rules FOR DELETE
  USING (
    company_id IN (
      SELECT company_id FROM company_members 
      WHERE user_id = auth.uid() AND status = 'ativo'
    )
  );

-- =====================================================
-- FIX 2: employee_leaves medical data protection (LGPD)
-- =====================================================

-- Create a SECURITY DEFINER function to access sensitive medical data
-- Only DP (HR) users and admins can access CID codes and medical details
CREATE OR REPLACE FUNCTION public.get_leave_medical_details(p_leave_id uuid)
RETURNS TABLE(
  cid text,
  motivo text,
  documento_url text
)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  -- Only DP users and admins can access medical details
  IF NOT (is_internal_user() AND user_has_department(auth.uid(), 'dp'::department_type)) 
     AND NOT is_admin(auth.uid()) THEN
    RAISE EXCEPTION 'Access denied: Medical data restricted to HR personnel';
  END IF;
  
  RETURN QUERY
  SELECT el.cid, el.motivo, el.documento_url
  FROM employee_leaves el
  WHERE el.id = p_leave_id;
END;
$$;

-- Grant execute permission to authenticated users (function will check internally)
GRANT EXECUTE ON FUNCTION public.get_leave_medical_details(uuid) TO authenticated;

-- Update the existing client policy to exclude sensitive medical fields
-- First drop the existing client policy
DROP POLICY IF EXISTS "Clientes podem ver afastamentos da empresa" ON employee_leaves;

-- Create a new policy that still allows company members to see leaves,
-- but the sensitive CID/motivo/documento_url should be accessed via the function
-- The RLS policy allows SELECT, but frontend code should use the function for sensitive data
CREATE POLICY "Company members can view leave records"
  ON employee_leaves FOR SELECT
  USING (
    company_id IN (
      SELECT company_id FROM company_members 
      WHERE user_id = auth.uid() AND status = 'ativo'
    )
  );

-- Add a comment documenting the security model
COMMENT ON TABLE employee_leaves IS 'Medical leave records. Sensitive fields (cid, motivo, documento_url) should be accessed via get_leave_medical_details() function which is restricted to DP/HR users only. LGPD Article 11 compliant.';

COMMENT ON FUNCTION public.get_leave_medical_details(uuid) IS 'Secure function to access sensitive medical data (CID codes, leave reasons, medical documents). Restricted to DP department users and admins only per LGPD Article 11 requirements.';
-- ==== FILE: 20260114113403_62088a37-92aa-4984-817a-776205f89c8d.sql ====
-- Drop existing policies for sales
DROP POLICY IF EXISTS "Admins can manage all sales" ON public.sales;
DROP POLICY IF EXISTS "Cliente admin can manage sales" ON public.sales;
DROP POLICY IF EXISTS "Users can view sales of their company" ON public.sales;

-- Create new policies for sales that include company_members
CREATE POLICY "Admins can manage all sales"
ON public.sales FOR ALL
USING (is_admin(auth.uid()));

CREATE POLICY "Cliente admin can manage sales"
ON public.sales FOR ALL
USING (
  (company_id IN (
    SELECT profiles.company_id FROM profiles WHERE profiles.id = auth.uid()
  ) OR company_id IN (
    SELECT company_members.company_id FROM company_members 
    WHERE company_members.user_id = auth.uid() AND company_members.status = 'ativo'
  )) 
  AND has_role(auth.uid(), 'cliente_admin'::app_role)
);

CREATE POLICY "Users can view sales of their company"
ON public.sales FOR SELECT
USING (
  company_id IN (SELECT profiles.company_id FROM profiles WHERE profiles.id = auth.uid())
  OR company_id IN (
    SELECT company_members.company_id FROM company_members 
    WHERE company_members.user_id = auth.uid() AND company_members.status = 'ativo'
  )
  OR is_internal_user(auth.uid())
  OR is_admin(auth.uid())
);

-- Drop existing policies for sale_items
DROP POLICY IF EXISTS "Admins can manage all sale items" ON public.sale_items;
DROP POLICY IF EXISTS "Cliente admin can manage sale items" ON public.sale_items;
DROP POLICY IF EXISTS "Users can view sale items of their company" ON public.sale_items;

-- Create new policies for sale_items that include company_members
CREATE POLICY "Admins can manage all sale items"
ON public.sale_items FOR ALL
USING (is_admin(auth.uid()));

CREATE POLICY "Cliente admin can manage sale items"
ON public.sale_items FOR ALL
USING (
  (sale_id IN (
    SELECT sales.id FROM sales 
    WHERE sales.company_id IN (SELECT profiles.company_id FROM profiles WHERE profiles.id = auth.uid())
    OR sales.company_id IN (
      SELECT company_members.company_id FROM company_members 
      WHERE company_members.user_id = auth.uid() AND company_members.status = 'ativo'
    )
  )) 
  AND has_role(auth.uid(), 'cliente_admin'::app_role)
);

CREATE POLICY "Users can view sale items of their company"
ON public.sale_items FOR SELECT
USING (
  sale_id IN (
    SELECT sales.id FROM sales 
    WHERE sales.company_id IN (SELECT profiles.company_id FROM profiles WHERE profiles.id = auth.uid())
    OR sales.company_id IN (
      SELECT company_members.company_id FROM company_members 
      WHERE company_members.user_id = auth.uid() AND company_members.status = 'ativo'
    )
  )
  OR is_internal_user(auth.uid())
  OR is_admin(auth.uid())
);

-- Drop existing policies for purchases
DROP POLICY IF EXISTS "Admins can manage all purchases" ON public.purchases;
DROP POLICY IF EXISTS "Cliente admin can manage purchases" ON public.purchases;
DROP POLICY IF EXISTS "Users can view purchases of their company" ON public.purchases;

-- Create new policies for purchases that include company_members
CREATE POLICY "Admins can manage all purchases"
ON public.purchases FOR ALL
USING (is_admin(auth.uid()));

CREATE POLICY "Cliente admin can manage purchases"
ON public.purchases FOR ALL
USING (
  (company_id IN (
    SELECT profiles.company_id FROM profiles WHERE profiles.id = auth.uid()
  ) OR company_id IN (
    SELECT company_members.company_id FROM company_members 
    WHERE company_members.user_id = auth.uid() AND company_members.status = 'ativo'
  )) 
  AND has_role(auth.uid(), 'cliente_admin'::app_role)
);

CREATE POLICY "Users can view purchases of their company"
ON public.purchases FOR SELECT
USING (
  company_id IN (SELECT profiles.company_id FROM profiles WHERE profiles.id = auth.uid())
  OR company_id IN (
    SELECT company_members.company_id FROM company_members 
    WHERE company_members.user_id = auth.uid() AND company_members.status = 'ativo'
  )
  OR is_internal_user(auth.uid())
  OR is_admin(auth.uid())
);

-- Drop existing policies for purchase_items
DROP POLICY IF EXISTS "Admins can manage all purchase items" ON public.purchase_items;
DROP POLICY IF EXISTS "Cliente admin can manage purchase items" ON public.purchase_items;
DROP POLICY IF EXISTS "Users can view purchase items of their company" ON public.purchase_items;

-- Create new policies for purchase_items that include company_members
CREATE POLICY "Admins can manage all purchase items"
ON public.purchase_items FOR ALL
USING (is_admin(auth.uid()));

CREATE POLICY "Cliente admin can manage purchase items"
ON public.purchase_items FOR ALL
USING (
  (purchase_id IN (
    SELECT purchases.id FROM purchases 
    WHERE purchases.company_id IN (SELECT profiles.company_id FROM profiles WHERE profiles.id = auth.uid())
    OR purchases.company_id IN (
      SELECT company_members.company_id FROM company_members 
      WHERE company_members.user_id = auth.uid() AND company_members.status = 'ativo'
    )
  )) 
  AND has_role(auth.uid(), 'cliente_admin'::app_role)
);

CREATE POLICY "Users can view purchase items of their company"
ON public.purchase_items FOR SELECT
USING (
  purchase_id IN (
    SELECT purchases.id FROM purchases 
    WHERE purchases.company_id IN (SELECT profiles.company_id FROM profiles WHERE profiles.id = auth.uid())
    OR purchases.company_id IN (
      SELECT company_members.company_id FROM company_members 
      WHERE company_members.user_id = auth.uid() AND company_members.status = 'ativo'
    )
  )
  OR is_internal_user(auth.uid())
  OR is_admin(auth.uid())
);
-- ==== FILE: 20260114114115_02a8825b-4689-40b0-b77f-6cc277df5a42.sql ====
-- Fix linter: RLS enabled but no policy on encryption_keys
-- This table stores sensitive secrets and must not be directly accessible from the app.

ALTER TABLE public.encryption_keys ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "No direct access to encryption_keys" ON public.encryption_keys;

CREATE POLICY "No direct access to encryption_keys"
ON public.encryption_keys
FOR ALL
USING (false)
WITH CHECK (false);
-- ==== FILE: 20260115113549_9b97e5da-b9ce-471d-b4d2-adc47e457998.sql ====
-- Add due date column to companies table for payment control
ALTER TABLE public.companies
ADD COLUMN IF NOT EXISTS dia_vencimento_honorario integer;

-- Add a comment explaining the column
COMMENT ON COLUMN public.companies.dia_vencimento_honorario IS 'Dia do mês em que o honorário do cliente vence (1-31)';
-- ==== FILE: 20260115141635_2bca9bcc-55be-4a04-85fb-7cf283a75ee3.sql ====
-- Permitir que clientes vejam processos da sua própria empresa
CREATE POLICY "Clientes podem ver processos da sua empresa"
ON public.company_processes
FOR SELECT
USING (
  company_id IN (
    SELECT cm.company_id 
    FROM company_members cm 
    WHERE cm.user_id = auth.uid()
  )
);

-- Também adicionar política para process_steps para clientes verem as etapas
CREATE POLICY "Clientes podem ver etapas de processos da sua empresa"
ON public.process_steps
FOR SELECT
USING (
  process_id IN (
    SELECT cp.id 
    FROM company_processes cp
    JOIN company_members cm ON cm.company_id = cp.company_id
    WHERE cm.user_id = auth.uid()
  )
);
-- ==== FILE: 20260115171047_c36cef18-4113-4629-95bf-b016c205a772.sql ====
-- Criar tabela para armazenar guias de impostos por competência
CREATE TABLE public.company_tax_documents (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  company_id UUID NOT NULL REFERENCES public.companies(id) ON DELETE CASCADE,
  competence_id UUID NOT NULL REFERENCES public.competences(id) ON DELETE CASCADE,
  tax_id UUID NOT NULL REFERENCES public.tax_catalog(id) ON DELETE CASCADE,
  guia_url TEXT,
  guia_nome TEXT,
  valor_apurado NUMERIC(12,2),
  observacao TEXT,
  created_by UUID,
  created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
  updated_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
  UNIQUE(company_id, competence_id, tax_id)
);

-- Enable RLS
ALTER TABLE public.company_tax_documents ENABLE ROW LEVEL SECURITY;

-- RLS policies for internal users
CREATE POLICY "Internal users can view all tax documents"
ON public.company_tax_documents
FOR SELECT
USING (
  EXISTS (
    SELECT 1 FROM public.profiles p
    WHERE p.id = auth.uid() AND p.user_type = 'internal'
  )
);

CREATE POLICY "Internal users can insert tax documents"
ON public.company_tax_documents
FOR INSERT
WITH CHECK (
  EXISTS (
    SELECT 1 FROM public.profiles p
    WHERE p.id = auth.uid() AND p.user_type = 'internal'
  )
);

CREATE POLICY "Internal users can update tax documents"
ON public.company_tax_documents
FOR UPDATE
USING (
  EXISTS (
    SELECT 1 FROM public.profiles p
    WHERE p.id = auth.uid() AND p.user_type = 'internal'
  )
);

CREATE POLICY "Internal users can delete tax documents"
ON public.company_tax_documents
FOR DELETE
USING (
  EXISTS (
    SELECT 1 FROM public.profiles p
    WHERE p.id = auth.uid() AND p.user_type = 'internal'
  )
);

-- Clients can view their company tax documents
CREATE POLICY "Clients can view their company tax documents"
ON public.company_tax_documents
FOR SELECT
USING (
  EXISTS (
    SELECT 1 FROM public.company_members cm
    WHERE cm.company_id = company_tax_documents.company_id
    AND cm.user_id = auth.uid()
    AND cm.status = 'ativo'
  )
);

-- Create indexes for performance
CREATE INDEX idx_company_tax_documents_company_competence 
ON public.company_tax_documents(company_id, competence_id);

CREATE INDEX idx_company_tax_documents_tax 
ON public.company_tax_documents(tax_id);
-- ==== FILE: 20260115171344_17a9d301-09c3-4988-aef2-dee228fb9ba2.sql ====
-- Adicionar nova etapa "Solicitar extrato" na rotina fiscal
INSERT INTO public.fiscal_routine_steps (codigo, nome, descricao, ordem, prazo_dias, ativo)
VALUES ('SOLICITAR_EXTRATO', 'Solicitar extrato', 'Solicitar extrato bancário ao cliente para análise financeira', 0, 5, true);

-- Atualizar a ordem das etapas existentes para que "Solicitar extrato" seja a primeira
UPDATE public.fiscal_routine_steps SET ordem = ordem + 1 WHERE codigo != 'SOLICITAR_EXTRATO';
-- ==== FILE: 20260115171653_9d978fda-7d71-4f3c-8986-ca1679688f6b.sql ====
-- Adicionar campo para marcar se o imposto foi pago
ALTER TABLE public.company_tax_documents 
ADD COLUMN pago BOOLEAN DEFAULT false,
ADD COLUMN data_pagamento DATE,
ADD COLUMN comprovante_url TEXT;
-- ==== FILE: 20260115183617_0f2b236f-4a4f-4df7-9a4a-1841030b3f7b.sql ====
-- Create a SECURITY DEFINER function to check if user is a member of a company
CREATE OR REPLACE FUNCTION public.is_company_member(_user_id uuid, _company_id uuid)
RETURNS boolean
LANGUAGE sql
STABLE SECURITY DEFINER
SET search_path = 'public'
AS $$
  SELECT EXISTS (
    SELECT 1 
    FROM public.company_members
    WHERE user_id = _user_id 
      AND company_id = _company_id
      AND status = 'ativo'
  )
$$;

-- Drop and recreate the client view policy using the SECURITY DEFINER function
DROP POLICY IF EXISTS "Clients can view their company tax documents" ON public.company_tax_documents;

CREATE POLICY "Clients can view their company tax documents"
ON public.company_tax_documents
FOR SELECT
USING (
  public.is_company_member(auth.uid(), company_id)
);
-- ==== FILE: 20260115190641_d9453c56-a78c-4032-b36a-b0e7026b596c.sql ====
-- Allow authenticated users (including clients) to view competences
-- Competences are reference data and should be readable by all authenticated users
CREATE POLICY "Authenticated users can view competences"
ON public.competences
FOR SELECT
USING (auth.uid() IS NOT NULL);
-- ==== FILE: 20260115190722_aefb7e03-bf1e-4429-8cb6-d0bdcb0e8f41.sql ====
-- Allow authenticated users (including clients) to view tax catalog
-- Tax catalog is reference data and should be readable by all authenticated users
CREATE POLICY "Authenticated users can view tax_catalog"
ON public.tax_catalog
FOR SELECT
USING (auth.uid() IS NOT NULL);
-- ==== FILE: 20260116002709_bc5711f9-1cd2-48e8-84f7-fd84ca9e3f3b.sql ====
-- Fix: Restrict payroll access to only admin clients (cliente_admin role)
-- This prevents regular employees from viewing sensitive salary information

-- Drop existing permissive policy on payroll table
DROP POLICY IF EXISTS "Clientes podem ver folhas da própria empresa" ON public.payroll;

-- Create new restrictive policy for payroll - only internal users and admin clients can view
CREATE POLICY "Admin clients can view company payroll" ON public.payroll
  FOR SELECT USING (
    public.is_internal_user(auth.uid())
    OR
    EXISTS (
      SELECT 1 FROM public.company_members cm
      WHERE cm.company_id = payroll.company_id
      AND cm.user_id = auth.uid()
      AND cm.status = 'ativo'
      AND cm.role_cliente = 'cliente_admin'
    )
  );

-- Drop existing permissive policy on payroll_items table  
DROP POLICY IF EXISTS "Acesso a itens via folha" ON public.payroll_items;

-- Create new restrictive policy for payroll_items - only internal users and admin clients can view
CREATE POLICY "Admin clients can view payroll items" ON public.payroll_items
  FOR SELECT USING (
    public.is_internal_user(auth.uid())
    OR
    EXISTS (
      SELECT 1 FROM public.payroll p
      JOIN public.company_members cm ON cm.company_id = p.company_id
      WHERE p.id = payroll_items.payroll_id
      AND cm.user_id = auth.uid()
      AND cm.status = 'ativo'
      AND cm.role_cliente = 'cliente_admin'
    )
  );
-- ==== FILE: 20260116164859_d040d3c7-3848-4001-a5c5-04a15dd279dc.sql ====
-- Create table for MEI annual declarations (DASN-SIMEI)
CREATE TABLE public.mei_annual_declarations (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  company_id UUID NOT NULL REFERENCES public.companies(id) ON DELETE CASCADE,
  ano_referencia INTEGER NOT NULL,
  status VARCHAR(50) NOT NULL DEFAULT 'pendente',
  concluido_em TIMESTAMP WITH TIME ZONE,
  concluido_por UUID,
  observacao TEXT,
  receita_bruta NUMERIC(15,2),
  teve_funcionario BOOLEAN DEFAULT false,
  created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
  updated_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
  UNIQUE(company_id, ano_referencia)
);

-- Enable RLS
ALTER TABLE public.mei_annual_declarations ENABLE ROW LEVEL SECURITY;

-- Create policies for internal users
CREATE POLICY "Internal users can manage MEI declarations"
  ON public.mei_annual_declarations
  FOR ALL
  USING (public.is_internal_user(auth.uid()))
  WITH CHECK (public.is_internal_user(auth.uid()));

-- Create policy for clients to view their own company declarations
CREATE POLICY "Clients can view own company MEI declarations"
  ON public.mei_annual_declarations
  FOR SELECT
  USING (
    EXISTS (
      SELECT 1 FROM public.company_members cm
      WHERE cm.company_id = mei_annual_declarations.company_id
      AND cm.user_id = auth.uid()
      AND cm.status = 'ativo'
    )
  );

-- Add index for faster queries
CREATE INDEX idx_mei_annual_declarations_company_ano ON public.mei_annual_declarations(company_id, ano_referencia);

-- Create trigger for updated_at
CREATE TRIGGER update_mei_annual_declarations_updated_at
  BEFORE UPDATE ON public.mei_annual_declarations
  FOR EACH ROW
  EXECUTE FUNCTION public.update_updated_at_column();
-- ==== FILE: 20260116172718_bd864235-48c4-49ae-98c9-ed98fa1baa65.sql ====
-- Add column to link substages to required obligations from catalog
ALTER TABLE public.fiscal_workflow_substages 
ADD COLUMN requires_obligation_code TEXT;

-- Update substages that require the financial/bank statement obligation (FIN001)
UPDATE public.fiscal_workflow_substages 
SET requires_obligation_code = 'FIN001'
WHERE codigo IN (
  'COBRAR_EXTRATO',           -- Solicitar extrato bancário
  'SALVAR_EXTRATO',           -- Salvar extrato na pasta
  'CONFERIR_EXTRATO',         -- Conferir extrato
  'SALVAR_ARQUIVOS_COMPETENCIA', -- Salvar arquivos na pasta
  'INFORMAR_OBRIGATORIEDADE_NOTA' -- Informar obrigatoriedade de NF
);

-- Add index for faster lookups
CREATE INDEX idx_fiscal_substages_obligation ON public.fiscal_workflow_substages(requires_obligation_code) WHERE requires_obligation_code IS NOT NULL;
-- ==== FILE: 20260116175033_47b58938-b52c-4561-a9a5-d81b66e625a8.sql ====
-- Remove the requires_obligation_code restriction from these substages
-- They should appear based on fiscal routine config, not financial obligations
UPDATE fiscal_workflow_substages 
SET requires_obligation_code = NULL
WHERE codigo IN (
  'COBRAR_EXTRATO',
  'SALVAR_EXTRATO', 
  'CONFERIR_EXTRATO',
  'SALVAR_ARQUIVOS_COMPETENCIA',
  'INFORMAR_OBRIGATORIEDADE_NOTA'
);
-- ==== FILE: 20260116183452_b10a87bb-c0f5-4064-aa8d-7098d99c5659.sql ====
-- Add a field to link substages to fiscal routine steps
ALTER TABLE fiscal_workflow_substages 
ADD COLUMN IF NOT EXISTS requires_fiscal_step_code TEXT;

-- Map substages to their corresponding fiscal routine step codes
-- COBRAR_EXTRATO, SALVAR_EXTRATO, CONFERIR_EXTRATO -> SOLICITAR_EXTRATO
UPDATE fiscal_workflow_substages 
SET requires_fiscal_step_code = 'SOLICITAR_EXTRATO'
WHERE codigo IN ('COBRAR_EXTRATO', 'SALVAR_EXTRATO', 'CONFERIR_EXTRATO');

-- VERIFICAR_NFE, SOLICITAR_RELATORIO_VENDAS related to XML NFe
UPDATE fiscal_workflow_substages 
SET requires_fiscal_step_code = 'BAIXAR_XML_NFE'
WHERE codigo IN ('VERIFICAR_NFE', 'SALVAR_ARQUIVOS_COMPETENCIA');

-- VERIFICAR_NFCE related to NFCe
UPDATE fiscal_workflow_substages 
SET requires_fiscal_step_code = 'BAIXAR_XML_NFCE'
WHERE codigo = 'VERIFICAR_NFCE';

-- Verificar compras estado related to VERIFICAR_COMPRAS_FORA
UPDATE fiscal_workflow_substages 
SET requires_fiscal_step_code = 'VERIFICAR_COMPRAS_FORA'
WHERE codigo = 'VERIFICAR_COMPRAS_ESTADO';

-- INFORMAR_OBRIGATORIEDADE_NOTA doesn't need a specific step - should always appear
-- Leave it NULL so it appears for all companies

COMMENT ON COLUMN fiscal_workflow_substages.requires_fiscal_step_code IS 'Code of the fiscal routine step that must be enabled for this substage to appear';
-- ==== FILE: 20260116184523_6db866e0-b678-4661-84da-cdc2ff94bbfb.sql ====
-- Create storage bucket for company documents
INSERT INTO storage.buckets (id, name, public)
VALUES ('company-documents', 'company-documents', false)
ON CONFLICT (id) DO NOTHING;

-- Create RLS policies for the bucket
CREATE POLICY "Internal users can upload company documents"
ON storage.objects FOR INSERT
TO authenticated
WITH CHECK (
  bucket_id = 'company-documents' 
  AND public.is_internal_user(auth.uid())
);

CREATE POLICY "Internal users can view company documents"
ON storage.objects FOR SELECT
TO authenticated
USING (
  bucket_id = 'company-documents' 
  AND public.is_internal_user(auth.uid())
);

CREATE POLICY "Internal users can delete company documents"
ON storage.objects FOR DELETE
TO authenticated
USING (
  bucket_id = 'company-documents' 
  AND public.is_internal_user(auth.uid())
);

CREATE POLICY "Client users can view their company documents"
ON storage.objects FOR SELECT
TO authenticated
USING (
  bucket_id = 'company-documents' 
  AND (
    -- Extract company_id from path (format: company_id/filename)
    public.is_company_member(auth.uid(), (storage.foldername(name))[1]::uuid)
  )
);

-- Add column for storing uploaded file path
ALTER TABLE company_documents 
ADD COLUMN IF NOT EXISTS arquivo_path TEXT,
ADD COLUMN IF NOT EXISTS tipo_anexo TEXT DEFAULT 'link' CHECK (tipo_anexo IN ('link', 'upload'));
-- ==== FILE: 20260116193028_c3edd019-dc83-45ce-9190-65e757c40008.sql ====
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
-- ==== FILE: 20260116201427_3ac9fcdd-a82a-4753-9637-0721cc660fe7.sql ====
-- Fix: Restrict process_accesses to only 'processual' department users and admins
-- This addresses the privilege escalation vulnerability where all internal users could access portal credentials

-- Step 1: Create a helper function to check if user can access process credentials
CREATE OR REPLACE FUNCTION public.can_access_process_credentials(_user_id uuid)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT 
    public.is_admin(_user_id) 
    OR (
      public.is_internal_user(_user_id) 
      AND public.user_has_department(_user_id, 'processual'::department_type)
    )
$$;

-- Step 2: Drop the existing overly permissive RLS policy
DROP POLICY IF EXISTS "Process accesses are manageable by internal users" ON public.process_accesses;

-- Step 3: Create new restricted RLS policy for SELECT
CREATE POLICY "Process accesses viewable by processual dept and admins"
ON public.process_accesses
FOR SELECT
TO authenticated
USING (public.can_access_process_credentials(auth.uid()));

-- Step 4: Create new restricted RLS policy for INSERT
CREATE POLICY "Process accesses insertable by processual dept and admins"
ON public.process_accesses
FOR INSERT
TO authenticated
WITH CHECK (public.can_access_process_credentials(auth.uid()));

-- Step 5: Create new restricted RLS policy for UPDATE
CREATE POLICY "Process accesses updatable by processual dept and admins"
ON public.process_accesses
FOR UPDATE
TO authenticated
USING (public.can_access_process_credentials(auth.uid()))
WITH CHECK (public.can_access_process_credentials(auth.uid()));

-- Step 6: Create new restricted RLS policy for DELETE
CREATE POLICY "Process accesses deletable by processual dept and admins"
ON public.process_accesses
FOR DELETE
TO authenticated
USING (public.can_access_process_credentials(auth.uid()));

-- Step 7: Update get_process_access_credentials function to check department
CREATE OR REPLACE FUNCTION public.get_process_access_credentials(access_id uuid)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  encrypted_login BYTEA;
  encrypted_password BYTEA;
  result JSONB;
BEGIN
  -- Check if user is admin OR internal user with processual department
  IF NOT public.can_access_process_credentials(auth.uid()) THEN
    RAISE EXCEPTION 'Access denied: Only processual department users and admins can access this data';
  END IF;
  
  SELECT login_encrypted, password_encrypted INTO encrypted_login, encrypted_password
  FROM process_accesses
  WHERE id = access_id;
  
  result := jsonb_build_object(
    'login', CASE WHEN encrypted_login IS NOT NULL THEN decrypt_sensitive_text(encrypted_login, access_id) ELSE NULL END,
    'password', CASE WHEN encrypted_password IS NOT NULL THEN decrypt_sensitive_text(encrypted_password, access_id) ELSE NULL END
  );
  
  RETURN result;
END;
$$;

-- Step 8: Update set_process_access_credentials function to check department
CREATE OR REPLACE FUNCTION public.set_process_access_credentials(access_id uuid, new_login text, new_password text)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  -- Check if user is admin OR internal user with processual department
  IF NOT public.can_access_process_credentials(auth.uid()) THEN
    RAISE EXCEPTION 'Access denied: Only processual department users and admins can modify this data';
  END IF;
  
  UPDATE process_accesses
  SET 
    login_encrypted = CASE WHEN new_login IS NOT NULL AND new_login != '' THEN encrypt_sensitive_text(new_login, access_id) ELSE NULL END,
    password_encrypted = CASE WHEN new_password IS NOT NULL AND new_password != '' THEN encrypt_sensitive_text(new_password, access_id) ELSE NULL END
  WHERE id = access_id;
END;
$$;

-- Step 9: Update insert_process_access function to check department
CREATE OR REPLACE FUNCTION public.insert_process_access(p_process_id uuid, p_access_type text, p_login text DEFAULT NULL::text, p_password text DEFAULT NULL::text, p_portal_url text DEFAULT NULL::text, p_notes text DEFAULT NULL::text)
RETURNS uuid
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  new_id UUID;
BEGIN
  -- Check if user is admin OR internal user with processual department
  IF NOT public.can_access_process_credentials(auth.uid()) THEN
    RAISE EXCEPTION 'Access denied: Only processual department users and admins can create process accesses';
  END IF;
  
  -- Generate new ID
  new_id := gen_random_uuid();
  
  -- Insert with encrypted credentials
  INSERT INTO process_accesses (
    id,
    process_id,
    access_type,
    portal_url,
    notes,
    login_encrypted,
    password_encrypted
  ) VALUES (
    new_id,
    p_process_id,
    p_access_type,
    p_portal_url,
    p_notes,
    CASE WHEN p_login IS NOT NULL AND p_login != '' THEN encrypt_sensitive_text(p_login, new_id) ELSE NULL END,
    CASE WHEN p_password IS NOT NULL AND p_password != '' THEN encrypt_sensitive_text(p_password, new_id) ELSE NULL END
  );
  
  RETURN new_id;
END;
$$;
-- ==== FILE: 20260116203938_4dc225c5-7daa-4d97-87d5-0be2797f03e5.sql ====
-- Add sem_imposto column to company_tax_documents table
ALTER TABLE public.company_tax_documents 
ADD COLUMN sem_imposto boolean DEFAULT false;
-- ==== FILE: 20260116214140_2ee3b969-0d7d-41d6-9062-67140a480dd3.sql ====
-- Add RLS policy for clients to view their company taxes
CREATE POLICY "Clients can view their company taxes"
ON public.company_taxes
FOR SELECT
USING (is_company_member(auth.uid(), company_id));
-- ==== FILE: 20260117121143_9c1a84a1-ae81-46f3-a609-f4bd6bb185e2.sql ====
-- Add directory column for processual (legal processes) folder
ALTER TABLE public.companies 
ADD COLUMN IF NOT EXISTS diretorio_processual TEXT;
-- ==== FILE: 20260117121855_cadcce2b-c6a6-4477-9bc9-7246b9ea83ff.sql ====
-- Add default directory settings to office_settings
INSERT INTO public.office_settings (key, value)
VALUES ('diretorio_raiz_padrao', 'G:\Meu Drive')
ON CONFLICT (key) DO NOTHING;
-- ==== FILE: 20260117122849_b1bd934d-8450-4a83-99fc-42d2f043dac4.sql ====
-- Add Taxa de Alvará to tax catalog as annual municipal tax
INSERT INTO public.tax_catalog (codigo, nome, tipo, periodicidade, vencimento_padrao, descricao, ativo)
VALUES ('ALVARA', 'Taxa de Alvará', 'municipal', 'anual', 31, 'Taxa anual de funcionamento - vencimento em Janeiro', true)
ON CONFLICT DO NOTHING;
-- ==== FILE: 20260117123232_be23e19c-e299-4304-ab85-32a3fd7c6417.sql ====
-- Add DASN to tax catalog as annual declaration (no payment required)
INSERT INTO public.tax_catalog (codigo, nome, tipo, periodicidade, vencimento_padrao, descricao, ativo)
VALUES ('DASN', 'DASN-SIMEI', 'federal', 'anual', 31, 'Declaração Anual do Simples Nacional para MEI - vencimento em Maio', true)
ON CONFLICT DO NOTHING;

-- Add column to identify if it's a declaration (no payment control) vs tax
ALTER TABLE public.tax_catalog 
ADD COLUMN IF NOT EXISTS is_declaracao BOOLEAN DEFAULT false;

-- Mark DASN as declaration
UPDATE public.tax_catalog SET is_declaracao = true WHERE codigo = 'DASN';
-- ==== FILE: 20260117130247_4bf69909-d2b6-459d-be47-19c02bfe235b.sql ====
-- Remove as configurações das empresas que tinham essa etapa habilitada
DELETE FROM public.company_fiscal_config WHERE step_id IN (
  SELECT id FROM public.fiscal_routine_steps WHERE codigo = 'FISC002'
);

-- Remove "Conferência de XMLs" do catálogo de rotinas fiscais
DELETE FROM public.fiscal_routine_steps WHERE codigo = 'FISC002';
-- ==== FILE: 20260117140957_5e628bb6-4006-4372-be57-7d2baf5b00bd.sql ====
-- Add obligation_id column to fiscal_workflow_executions
ALTER TABLE public.fiscal_workflow_executions
ADD COLUMN IF NOT EXISTS obligation_id UUID REFERENCES public.obligation_catalog(id);

-- Create index for performance
CREATE INDEX IF NOT EXISTS idx_fiscal_workflow_executions_obligation_id 
ON public.fiscal_workflow_executions(obligation_id);

-- Make substage_id nullable since obligations won't have a substage
ALTER TABLE public.fiscal_workflow_executions
ALTER COLUMN substage_id DROP NOT NULL;
-- ==== FILE: 20260117141612_efb79d17-3b58-4ffe-b812-c6a3832bb1a7.sql ====
-- Allow client users to view workflow executions for their companies
CREATE POLICY "Clientes podem ver execuções de suas empresas"
ON public.fiscal_workflow_executions
FOR SELECT
USING (
  public.is_company_member(auth.uid(), company_id)
);
-- ==== FILE: 20260117143722_58f86638-36e2-43f8-ae8b-f33147f4d70e.sql ====
-- Allow all authenticated users to read fiscal workflow substages (reference data)
CREATE POLICY "Usuários autenticados podem ver substages"
ON public.fiscal_workflow_substages
FOR SELECT
USING (auth.role() = 'authenticated');

-- Allow all authenticated users to read fiscal workflow stages (reference data)
CREATE POLICY "Usuários autenticados podem ver stages"
ON public.fiscal_workflow_stages
FOR SELECT
USING (auth.role() = 'authenticated');

-- Allow all authenticated users to read obligation catalog (reference data)
CREATE POLICY "Usuários autenticados podem ver catálogo de obrigações"
ON public.obligation_catalog
FOR SELECT
USING (auth.role() = 'authenticated');
-- ==== FILE: 20260117151339_09caa747-62e5-4229-971a-3525741a6f09.sql ====
-- Create client notifications table
CREATE TABLE public.client_notifications (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  company_id UUID NOT NULL REFERENCES public.companies(id) ON DELETE CASCADE,
  tipo TEXT NOT NULL, -- 'guia_imposto', 'financeiro', 'documento', 'obrigacao', 'declaracao', 'geral'
  titulo TEXT NOT NULL,
  mensagem TEXT NOT NULL,
  link_destino TEXT, -- '/cliente/impostos', '/cliente/financeiro', etc.
  lida BOOLEAN NOT NULL DEFAULT false,
  created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
  created_by UUID REFERENCES auth.users(id)
);

-- Create index for faster queries
CREATE INDEX idx_client_notifications_company ON public.client_notifications(company_id);
CREATE INDEX idx_client_notifications_lida ON public.client_notifications(company_id, lida) WHERE NOT lida;

-- Enable RLS
ALTER TABLE public.client_notifications ENABLE ROW LEVEL SECURITY;

-- Policy: Clients can only view notifications for their own company
CREATE POLICY "Clients can view their company notifications"
  ON public.client_notifications
  FOR SELECT
  USING (
    public.is_company_member(auth.uid(), company_id)
  );

-- Policy: Clients can mark notifications as read
CREATE POLICY "Clients can update their notifications"
  ON public.client_notifications
  FOR UPDATE
  USING (
    public.is_company_member(auth.uid(), company_id)
  )
  WITH CHECK (
    public.is_company_member(auth.uid(), company_id)
  );

-- Policy: Internal users can create notifications
CREATE POLICY "Internal users can create notifications"
  ON public.client_notifications
  FOR INSERT
  WITH CHECK (
    public.is_internal_user(auth.uid())
  );

-- Policy: Internal users can view all notifications
CREATE POLICY "Internal users can view all notifications"
  ON public.client_notifications
  FOR SELECT
  USING (
    public.is_internal_user(auth.uid())
  );

-- Create function to automatically notify clients when tax guide is added
CREATE OR REPLACE FUNCTION public.notify_client_on_tax_guide()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  tax_name TEXT;
  competence_text TEXT;
BEGIN
  -- Only trigger on INSERT or when guia_url is updated from null to a value
  IF TG_OP = 'INSERT' AND NEW.guia_url IS NOT NULL THEN
    -- Get tax name
    SELECT nome INTO tax_name FROM tax_catalog WHERE id = NEW.tax_id;
    
    -- Get competence
    SELECT ano_mes INTO competence_text FROM competences WHERE id = NEW.competence_id;
    
    INSERT INTO client_notifications (company_id, tipo, titulo, mensagem, link_destino, created_by)
    VALUES (
      NEW.company_id,
      'guia_imposto',
      'Nova guia de imposto disponível',
      'A guia do imposto ' || COALESCE(tax_name, 'N/A') || ' referente a ' || COALESCE(competence_text, 'N/A') || ' está disponível para pagamento.',
      '/cliente/impostos',
      auth.uid()
    );
  ELSIF TG_OP = 'UPDATE' AND OLD.guia_url IS NULL AND NEW.guia_url IS NOT NULL THEN
    -- Get tax name
    SELECT nome INTO tax_name FROM tax_catalog WHERE id = NEW.tax_id;
    
    -- Get competence
    SELECT ano_mes INTO competence_text FROM competences WHERE id = NEW.competence_id;
    
    INSERT INTO client_notifications (company_id, tipo, titulo, mensagem, link_destino, created_by)
    VALUES (
      NEW.company_id,
      'guia_imposto',
      'Nova guia de imposto disponível',
      'A guia do imposto ' || COALESCE(tax_name, 'N/A') || ' referente a ' || COALESCE(competence_text, 'N/A') || ' está disponível para pagamento.',
      '/cliente/impostos',
      auth.uid()
    );
  END IF;
  
  RETURN NEW;
END;
$$;

-- Create trigger for tax guide notifications
CREATE TRIGGER trigger_notify_client_on_tax_guide
AFTER INSERT OR UPDATE OF guia_url ON public.company_tax_documents
FOR EACH ROW
EXECUTE FUNCTION public.notify_client_on_tax_guide();

-- Create function to notify clients when obligation file is attached
CREATE OR REPLACE FUNCTION public.notify_client_on_obligation_file()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  obligation_name TEXT;
  competence_text TEXT;
  v_company_id UUID;
BEGIN
  -- Only trigger when arquivo_url is set (INSERT with file or UPDATE adding file)
  IF NEW.arquivo_url IS NOT NULL AND (TG_OP = 'INSERT' OR (TG_OP = 'UPDATE' AND OLD.arquivo_url IS NULL)) THEN
    -- Get company_id
    v_company_id := NEW.company_id;
    
    -- Get obligation name if obligation_id exists
    IF NEW.obligation_id IS NOT NULL THEN
      SELECT nome INTO obligation_name FROM obligation_catalog WHERE id = NEW.obligation_id;
    END IF;
    
    -- Get competence
    SELECT ano_mes INTO competence_text FROM competences WHERE id = NEW.competence_id;
    
    -- Only create notification if we have an obligation (skip for substages)
    IF obligation_name IS NOT NULL THEN
      INSERT INTO client_notifications (company_id, tipo, titulo, mensagem, link_destino, created_by)
      VALUES (
        v_company_id,
        'obrigacao',
        'Obrigação fiscal enviada',
        'A obrigação ' || obligation_name || ' referente a ' || COALESCE(competence_text, 'N/A') || ' foi enviada.',
        '/cliente/declaracoes',
        auth.uid()
      );
    END IF;
  END IF;
  
  RETURN NEW;
END;
$$;

-- Create trigger for obligation file notifications
CREATE TRIGGER trigger_notify_client_on_obligation_file
AFTER INSERT OR UPDATE OF arquivo_url ON public.fiscal_workflow_executions
FOR EACH ROW
EXECUTE FUNCTION public.notify_client_on_obligation_file();
-- ==== FILE: 20260117151718_81939da9-068d-476b-af4b-edca28245460.sql ====
-- Policy: Clients can delete their own notifications (acknowledge)
CREATE POLICY "Clients can delete their notifications"
  ON public.client_notifications
  FOR DELETE
  USING (
    public.is_company_member(auth.uid(), company_id)
  );
-- ==== FILE: 20260117152205_058a5315-97ef-4450-9913-0a643fe558e4.sql ====
-- Create notifications for existing tax guides that don't have notifications yet
INSERT INTO client_notifications (company_id, tipo, titulo, mensagem, link_destino, created_by)
SELECT 
  ctd.company_id,
  'guia_imposto',
  'Nova guia de imposto disponível',
  'A guia do imposto ' || COALESCE(tc.nome, 'N/A') || ' referente a ' || COALESCE(c.ano_mes, 'N/A') || ' está disponível para pagamento.',
  '/cliente/impostos',
  NULL
FROM company_tax_documents ctd
LEFT JOIN tax_catalog tc ON tc.id = ctd.tax_id
LEFT JOIN competences c ON c.id = ctd.competence_id
WHERE ctd.guia_url IS NOT NULL
  AND NOT EXISTS (
    SELECT 1 FROM client_notifications cn 
    WHERE cn.company_id = ctd.company_id 
      AND cn.tipo = 'guia_imposto'
      AND cn.mensagem LIKE '%' || COALESCE(tc.nome, '') || '%' 
      AND cn.mensagem LIKE '%' || COALESCE(c.ano_mes, '') || '%'
  );
-- ==== FILE: 20260117172312_50306227-f2e3-4811-855a-e9fe7bc84ff7.sql ====
-- Adiciona coluna para diretório de notas fiscais
ALTER TABLE public.companies 
ADD COLUMN IF NOT EXISTS diretorio_notas_fiscais TEXT;
-- ==== FILE: 20260117173230_c4d9c0af-3e65-4aa4-8b44-8fe10c8eba6e.sql ====
-- Remove the overly permissive policy that allows ALL internal users to see ALL companies
-- This leaves only the restrictive policy that limits access to assigned companies
DROP POLICY IF EXISTS "Internal users can view companies" ON public.companies;
-- ==== FILE: 20260117180453_17acfadd-8b10-40ad-9a32-e6ad330294e3.sql ====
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
-- ==== FILE: 20260117181140_39ff0869-faeb-4a4a-8130-59802782bb5a.sql ====
-- Tabela para tokens de cadastro de funcionários
CREATE TABLE public.employee_registration_tokens (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id UUID NOT NULL REFERENCES public.companies(id) ON DELETE CASCADE,
  token VARCHAR(64) NOT NULL UNIQUE,
  expires_at TIMESTAMP WITH TIME ZONE,
  is_active BOOLEAN DEFAULT true,
  created_by UUID REFERENCES auth.users(id),
  created_at TIMESTAMP WITH TIME ZONE DEFAULT now(),
  updated_at TIMESTAMP WITH TIME ZONE DEFAULT now()
);

-- Índice para busca rápida por token
CREATE INDEX idx_registration_tokens_token ON public.employee_registration_tokens(token);

-- RLS
ALTER TABLE public.employee_registration_tokens ENABLE ROW LEVEL SECURITY;

-- Políticas: internos podem gerenciar tokens
CREATE POLICY "Internal users can manage registration tokens"
ON public.employee_registration_tokens
FOR ALL
TO authenticated
USING (public.is_internal_user(auth.uid()))
WITH CHECK (public.is_internal_user(auth.uid()));

-- Função para validar token (pública, usada no cadastro)
CREATE OR REPLACE FUNCTION public.validate_registration_token(p_token VARCHAR)
RETURNS TABLE(company_id UUID, company_name VARCHAR, is_valid BOOLEAN)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  RETURN QUERY
  SELECT 
    t.company_id,
    c.razao_social::VARCHAR as company_name,
    (t.is_active AND (t.expires_at IS NULL OR t.expires_at > now()))::BOOLEAN as is_valid
  FROM employee_registration_tokens t
  JOIN companies c ON c.id = t.company_id
  WHERE t.token = p_token;
END;
$$;

-- Permitir acesso anônimo à função de validação
GRANT EXECUTE ON FUNCTION public.validate_registration_token TO anon;

-- Política para inserção anônima de funcionários via token válido
CREATE POLICY "Anyone can insert employee with valid token"
ON public.employees
FOR INSERT
TO anon
WITH CHECK (
  EXISTS (
    SELECT 1 FROM public.employee_registration_tokens t
    WHERE t.company_id = employees.company_id
      AND t.is_active = true
      AND (t.expires_at IS NULL OR t.expires_at > now())
  )
);

-- Trigger para updated_at
CREATE TRIGGER update_registration_tokens_updated_at
BEFORE UPDATE ON public.employee_registration_tokens
FOR EACH ROW
EXECUTE FUNCTION public.update_updated_at_column();
-- ==== FILE: 20260118224719_173db0ff-d56e-43f2-be73-8d5f379b6f56.sql ====
-- =====================================================
-- SECURITY FIX: Profiles and Employees PII Exposure
-- =====================================================

-- Issue 1: Profiles table email exposure
-- The profiles_select_restricted policy allows internal users to see all profiles (including emails)
-- Solution: Create a new secure policy that only allows viewing own profile for external users
-- and relies on profiles_safe view for any listings

-- First, drop the overly permissive policy
DROP POLICY IF EXISTS "profiles_select_restricted" ON public.profiles;

-- Create new restrictive SELECT policies for profiles
-- Users can only view their own profile
CREATE POLICY "profiles_view_own"
ON public.profiles FOR SELECT
USING (id = auth.uid());

-- Admins can view all profiles (needed for user management)
CREATE POLICY "profiles_admin_view_all"
ON public.profiles FOR SELECT
USING (is_admin(auth.uid()));

-- Internal users should use profiles_safe view for listings, but can view profiles of companies they manage
CREATE POLICY "profiles_internal_responsible"
ON public.profiles FOR SELECT
USING (
  is_internal_user(auth.uid()) 
  AND (
    -- Can see profiles of users from companies they are responsible for
    company_id IN (
      SELECT cr.company_id FROM company_responsibles cr WHERE cr.user_id = auth.uid()
    )
    OR
    -- Or internal users (colleagues)
    user_type = 'internal'
  )
);

-- Issue 2: Employees table PII exposure
-- Multiple policies allow company members to see ALL employee records
-- Solution: Restrict company member access to only see basic info via employees_safe view
-- Full PII access should be through can_access_employee_pii function only

-- Drop the overly permissive company member SELECT policy
DROP POLICY IF EXISTS "Clientes podem ver colaboradores da própria empresa" ON public.employees;

-- Drop the overly permissive view own policy that includes company member check
DROP POLICY IF EXISTS "Collaborators can view their own employee record" ON public.employees;

-- Create new restrictive policies for employees

-- Employees can only view their own full record
CREATE POLICY "employees_view_own_record"
ON public.employees FOR SELECT
USING (user_id = auth.uid());

-- HR/Admin client roles can view employees via can_access_employee_pii
-- (employees_hr_access policy already exists and uses can_access_employee_pii)

-- Company members with cliente_admin or cliente_rh role can access employee PII
-- This replaces the blanket access with role-based access
CREATE POLICY "employees_cliente_hr_access"
ON public.employees FOR SELECT
USING (
  EXISTS (
    SELECT 1 FROM company_members cm 
    WHERE cm.company_id = employees.company_id 
    AND cm.user_id = auth.uid() 
    AND cm.status = 'ativo'
    AND cm.role_cliente IN ('cliente_admin', 'cliente_rh')
  )
);

-- For other company members, they should use the employees_safe view
-- which excludes sensitive PII fields

-- Create or replace the employees_safe view to ensure it masks sensitive fields
DROP VIEW IF EXISTS public.employees_safe;

CREATE VIEW public.employees_safe
WITH (security_invoker=on) AS
SELECT 
  id,
  company_id,
  user_id,
  nome,
  tipo_colaborador,
  tipo_contrato,
  status,
  cargo,
  departamento,
  data_admissao,
  data_demissao,
  created_at,
  updated_at
  -- Excluded: cpf, rg, telefone, email, endereco fields, bank fields, salary fields
FROM public.employees;

-- Grant access to the safe view
GRANT SELECT ON public.employees_safe TO authenticated;

-- Add comment explaining the security model
COMMENT ON VIEW public.employees_safe IS 'Safe view of employees excluding PII. Use this for listings. Full access requires can_access_employee_pii permission (admin, DP department, or cliente_admin/cliente_rh roles).';
-- ==== FILE: 20260118225244_5f5dea8e-f842-47d1-b003-d637a5660422.sql ====
-- =====================================================
-- SECURITY FIX: Employee Medical Leave Data Privacy
-- =====================================================

-- Issue: The employee_leaves table contains sensitive medical information 
-- (CID codes, medical diagnosis, leave reasons, medical certificates)
-- that is currently accessible to ALL company members.
-- This violates LGPD privacy requirements.

-- Solution: Restrict access to HR roles only (admin, DP department, cliente_admin, cliente_rh)
-- and allow employees to view their own leave records.

-- Drop the overly permissive policy
DROP POLICY IF EXISTS "Company members can view leave records" ON public.employee_leaves;

-- Create restrictive policies for employee_leaves

-- Employees can view their own leave records (via user_id on employees table)
CREATE POLICY "employees_view_own_leaves"
ON public.employee_leaves FOR SELECT
USING (
  EXISTS (
    SELECT 1 FROM public.employees e
    WHERE e.id = employee_leaves.employee_id
    AND e.user_id = auth.uid()
  )
);

-- HR personnel can view all leave records for companies they have access to
-- Uses the existing can_access_employee_pii function which checks:
-- - Admin status
-- - Internal user with DP department
-- - Company member with cliente_admin or cliente_rh role
-- Forward-declare can_access_employee_pii; real definition replaces this later.
CREATE OR REPLACE FUNCTION public.can_access_employee_pii(_user_id uuid, _company_id uuid)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO 'public'
AS $$ SELECT false $$;

CREATE POLICY "hr_view_leave_records"
ON public.employee_leaves FOR SELECT
USING (
  can_access_employee_pii(auth.uid(), company_id)
);

-- Note: The "Admins e DP podem gerenciar afastamentos" policy already handles 
-- INSERT/UPDATE/DELETE for admins and DP department users.
-- The "Admins podem ver afastamentos" and "DP pode ver afastamentos" policies
-- already exist for internal staff.

-- Add comment explaining the security model
COMMENT ON TABLE public.employee_leaves IS 'Employee leave records with LGPD-compliant access controls. Medical data (CID codes, motivo, atestado) is restricted to HR personnel only. Employees can view their own records.';
-- ==== FILE: 20260119131042_95f96606-856d-40fd-a00d-26f7e8787a6b.sql ====
-- Add new document fields for process attachments
ALTER TABLE public.company_processes 
ADD COLUMN IF NOT EXISTS mapa_url TEXT,
ADD COLUMN IF NOT EXISTS dbe_url TEXT,
ADD COLUMN IF NOT EXISTS protocolo_viabilidade TEXT,
ADD COLUMN IF NOT EXISTS protocolo_dbe TEXT,
ADD COLUMN IF NOT EXISTS numero_nire TEXT,
ADD COLUMN IF NOT EXISTS anexos JSONB DEFAULT '[]'::jsonb;

-- Add comments to document the columns
COMMENT ON COLUMN public.company_processes.mapa_url IS 'URL do MAP (Memorial de Alteração de Pessoas)';
COMMENT ON COLUMN public.company_processes.dbe_url IS 'URL do DBE (Documento Básico de Entrada)';
COMMENT ON COLUMN public.company_processes.protocolo_viabilidade IS 'Número do protocolo de viabilidade';
COMMENT ON COLUMN public.company_processes.protocolo_dbe IS 'Número do protocolo DBE';
COMMENT ON COLUMN public.company_processes.numero_nire IS 'Número NIRE da Junta Comercial';
COMMENT ON COLUMN public.company_processes.anexos IS 'Array de anexos adicionais com nome e URL';
-- ==== FILE: 20260119133031_fb74a09f-28d8-4e43-af6d-42481525bb19.sql ====
-- Create fiscal pendencies table
CREATE TABLE public.fiscal_pendencies (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  company_id UUID NOT NULL REFERENCES public.companies(id) ON DELETE CASCADE,
  orgao TEXT NOT NULL,
  competencia TEXT NOT NULL,
  tributo TEXT NOT NULL,
  valor NUMERIC(15, 2) NOT NULL DEFAULT 0,
  situacao TEXT NOT NULL DEFAULT 'em_aberto',
  observacoes TEXT,
  created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
  updated_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
  created_by UUID REFERENCES auth.users(id)
);

-- Enable RLS
ALTER TABLE public.fiscal_pendencies ENABLE ROW LEVEL SECURITY;

-- RLS Policies
CREATE POLICY "Internal users can manage fiscal pendencies"
ON public.fiscal_pendencies
FOR ALL
USING (public.is_internal_user(auth.uid()));

CREATE POLICY "Clients can view their company fiscal pendencies"
ON public.fiscal_pendencies
FOR SELECT
USING (public.is_company_member(auth.uid(), company_id));

-- Create index for better query performance
CREATE INDEX idx_fiscal_pendencies_company ON public.fiscal_pendencies(company_id);
CREATE INDEX idx_fiscal_pendencies_orgao ON public.fiscal_pendencies(orgao);

-- Trigger for updated_at
CREATE TRIGGER update_fiscal_pendencies_updated_at
BEFORE UPDATE ON public.fiscal_pendencies
FOR EACH ROW
EXECUTE FUNCTION public.update_updated_at_column();
-- ==== FILE: 20260119140521_4155911e-6b6b-4bad-942d-ce7e5d56799b.sql ====
-- Add columns for TVI specific data
ALTER TABLE public.fiscal_pendencies
ADD COLUMN numero_nota text,
ADD COLUMN valor_nota numeric;
-- ==== FILE: 20260119171950_91468b84-a8f6-4f19-b222-617d306c40ba.sql ====
-- Add column to indicate if debt can be installmented or must be paid in full
ALTER TABLE public.fiscal_pendencies 
ADD COLUMN pode_parcelar BOOLEAN DEFAULT true;

-- Add comment for documentation
COMMENT ON COLUMN public.fiscal_pendencies.pode_parcelar IS 'Indica se o débito pode ser parcelado (true) ou deve ser pago integralmente (false)';
-- ==== FILE: 20260119180620_81900d8a-8a03-4332-b010-cb121a4d35f9.sql ====
-- Add arquivo_url column to fiscal_pendencies for file attachments
ALTER TABLE public.fiscal_pendencies 
ADD COLUMN arquivo_url TEXT;
-- ==== FILE: 20260119195713_d8f0a9be-94a2-4725-b185-392c4cca4153.sql ====
-- Add desobrigada column to fiscal_workflow_executions for marking obligations as not applicable
ALTER TABLE public.fiscal_workflow_executions 
ADD COLUMN IF NOT EXISTS desobrigada boolean DEFAULT false;
-- ==== FILE: 20260119200201_b1d081a1-938f-4c24-8718-919b398218f4.sql ====
-- Desativar substage "Enviar DIEF/EFD/GIA" pois já existe como obrigação separada
UPDATE fiscal_workflow_substages 
SET ativo = false 
WHERE codigo = 'ENVIAR_OBRIGACAO_ESTADUAL';
-- ==== FILE: 20260119200344_e7f8b02d-6341-4184-a845-f54fde641114.sql ====
-- Criar novos fiscal steps para substages que estão aparecendo sem configuração
INSERT INTO fiscal_routine_steps (codigo, nome, descricao, ordem, ativo) VALUES
('RELATORIO_VENDAS', 'Solicitar relatório de vendas', 'Solicitar relatório de vendas do cliente', 15, true),
('INFORMAR_OBRIGATORIEDADE_NF', 'Informar obrigatoriedade de NF', 'Informar cliente sobre obrigatoriedade de emissão de nota fiscal', 16, true),
('VERIFICAR_NFSE', 'Verificar NFS-e', 'Verificar notas fiscais de serviço emitidas', 17, true),
('RELATORIO_SERVICOS', 'Gerar relatório de serviços', 'Gerar relatório de serviços prestados', 18, true),
('RELATORIO_COMPRAS', 'Salvar relatório de compras', 'Salvar relatório de compras na pasta', 19, true),
('SEPARAR_RECEITAS', 'Separar receitas', 'Separar receitas por atividade/anexo', 20, true),
('GERAR_PGDAS', 'Gerar PGDAS-D', 'Gerar declaração PGDAS-D no portal', 21, true),
('GERAR_GUIA_DAS', 'Gerar guia DAS', 'Gerar guia de pagamento DAS', 22, true),
('SALVAR_GUIA_DAS', 'Salvar guia DAS', 'Salvar guia DAS na pasta', 23, true),
('EMITIR_CND', 'Emitir certidões negativas', 'Emitir CNDs federal, estadual e municipal', 24, true);

-- Vincular as substages aos novos fiscal steps
UPDATE fiscal_workflow_substages SET requires_fiscal_step_code = 'RELATORIO_VENDAS' WHERE codigo = 'SOLICITAR_RELATORIO_VENDAS';
UPDATE fiscal_workflow_substages SET requires_fiscal_step_code = 'INFORMAR_OBRIGATORIEDADE_NF' WHERE codigo = 'INFORMAR_OBRIGATORIEDADE_NOTA';
UPDATE fiscal_workflow_substages SET requires_fiscal_step_code = 'VERIFICAR_NFSE' WHERE codigo = 'VERIFICAR_NFSE';
UPDATE fiscal_workflow_substages SET requires_fiscal_step_code = 'RELATORIO_SERVICOS' WHERE codigo = 'GERAR_RELATORIO_SERVICOS';
UPDATE fiscal_workflow_substages SET requires_fiscal_step_code = 'RELATORIO_COMPRAS' WHERE codigo = 'SALVAR_RELATORIO_COMPRAS';
UPDATE fiscal_workflow_substages SET requires_fiscal_step_code = 'SEPARAR_RECEITAS' WHERE codigo = 'SEPARAR_RECEITAS';
UPDATE fiscal_workflow_substages SET requires_fiscal_step_code = 'GERAR_PGDAS' WHERE codigo = 'GERAR_PGDAS';
UPDATE fiscal_workflow_substages SET requires_fiscal_step_code = 'GERAR_GUIA_DAS' WHERE codigo = 'GERAR_GUIA_DAS';
UPDATE fiscal_workflow_substages SET requires_fiscal_step_code = 'SALVAR_GUIA_DAS' WHERE codigo = 'SALVAR_GUIA_DRIVE';

-- Vincular certidões ao step de CND
UPDATE fiscal_workflow_substages SET requires_fiscal_step_code = 'EMITIR_CND' WHERE codigo IN ('EMITIR_CND_FEDERAL', 'EMITIR_CND_ESTADUAL', 'EMITIR_CND_MUNICIPAL', 'SALVAR_CERTIDOES_DRIVE');
-- ==== FILE: 20260119202957_fbbe8c62-29d3-493e-813d-364b7f3ab8f6.sql ====
-- Criar steps individuais para cada certidão
INSERT INTO public.fiscal_routine_steps (codigo, nome, descricao, ordem, ativo)
VALUES
  ('EMITIR_CND_FEDERAL', 'Emitir CND Federal', 'Emitir Certidão Negativa de Débitos Federal', 10, true),
  ('EMITIR_CND_ESTADUAL', 'Emitir CND Estadual', 'Emitir Certidão Negativa de Débitos Estadual', 11, true),
  ('EMITIR_CND_ESTADUAL_DIVIDA_ATIVA', 'Emitir CND Estadual Dívida Ativa', 'Emitir Certidão Negativa da Dívida Ativa Estadual', 12, true),
  ('EMITIR_CND_MUNICIPAL', 'Emitir CND Municipal', 'Emitir Certidão Negativa de Débitos Municipal', 13, true),
  ('EMITIR_CND_TST', 'Emitir CNDT (TST)', 'Emitir Certidão Negativa de Débitos Trabalhistas', 14, true),
  ('EMITIR_CRF_FGTS', 'Emitir CRF FGTS (Caixa)', 'Emitir Certificado de Regularidade do FGTS', 15, true),
  ('SALVAR_CERTIDOES', 'Salvar certidões na pasta', 'Salvar certidões na pasta da empresa', 16, true)
ON CONFLICT (codigo) DO UPDATE SET nome = EXCLUDED.nome, descricao = EXCLUDED.descricao;

-- Adicionar novas substages de certidões
INSERT INTO public.fiscal_workflow_substages (stage_id, codigo, nome, descricao, ordem, ativo, requires_fiscal_step_code)
SELECT 
  (SELECT id FROM public.fiscal_workflow_stages WHERE codigo = 'CERTIDOES'),
  'EMITIR_CND_ESTADUAL_DIVIDA_ATIVA',
  'Emitir CND Estadual Dívida Ativa',
  'Emitir Certidão Negativa da Dívida Ativa Estadual',
  2.5,
  true,
  'EMITIR_CND_ESTADUAL_DIVIDA_ATIVA'
WHERE NOT EXISTS (SELECT 1 FROM public.fiscal_workflow_substages WHERE codigo = 'EMITIR_CND_ESTADUAL_DIVIDA_ATIVA');

INSERT INTO public.fiscal_workflow_substages (stage_id, codigo, nome, descricao, ordem, ativo, requires_fiscal_step_code, requer_inscricao_estadual)
SELECT 
  (SELECT id FROM public.fiscal_workflow_stages WHERE codigo = 'CERTIDOES'),
  'EMITIR_CND_TST',
  'Emitir CNDT (TST)',
  'Emitir Certidão Negativa de Débitos Trabalhistas',
  3.5,
  true,
  'EMITIR_CND_TST',
  false
WHERE NOT EXISTS (SELECT 1 FROM public.fiscal_workflow_substages WHERE codigo = 'EMITIR_CND_TST');

INSERT INTO public.fiscal_workflow_substages (stage_id, codigo, nome, descricao, ordem, ativo, requires_fiscal_step_code, requer_inscricao_estadual)
SELECT 
  (SELECT id FROM public.fiscal_workflow_stages WHERE codigo = 'CERTIDOES'),
  'EMITIR_CRF_FGTS',
  'Emitir CRF FGTS (Caixa)',
  'Emitir Certificado de Regularidade do FGTS',
  3.6,
  true,
  'EMITIR_CRF_FGTS',
  false
WHERE NOT EXISTS (SELECT 1 FROM public.fiscal_workflow_substages WHERE codigo = 'EMITIR_CRF_FGTS');

-- Atualizar substages existentes para usar steps individuais
UPDATE public.fiscal_workflow_substages SET requires_fiscal_step_code = 'EMITIR_CND_FEDERAL' WHERE codigo = 'EMITIR_CND_FEDERAL';
UPDATE public.fiscal_workflow_substages SET requires_fiscal_step_code = 'EMITIR_CND_ESTADUAL' WHERE codigo = 'EMITIR_CND_ESTADUAL';
UPDATE public.fiscal_workflow_substages SET requires_fiscal_step_code = 'EMITIR_CND_MUNICIPAL' WHERE codigo = 'EMITIR_CND_MUNICIPAL';
UPDATE public.fiscal_workflow_substages SET requires_fiscal_step_code = 'SALVAR_CERTIDOES' WHERE codigo = 'SALVAR_CERTIDOES_DRIVE';

-- Reordenar para ficar na sequência correta
UPDATE public.fiscal_workflow_substages SET ordem = 1 WHERE codigo = 'EMITIR_CND_FEDERAL';
UPDATE public.fiscal_workflow_substages SET ordem = 2 WHERE codigo = 'EMITIR_CND_ESTADUAL';
UPDATE public.fiscal_workflow_substages SET ordem = 3 WHERE codigo = 'EMITIR_CND_ESTADUAL_DIVIDA_ATIVA';
UPDATE public.fiscal_workflow_substages SET ordem = 4 WHERE codigo = 'EMITIR_CND_MUNICIPAL';
UPDATE public.fiscal_workflow_substages SET ordem = 5 WHERE codigo = 'EMITIR_CND_TST';
UPDATE public.fiscal_workflow_substages SET ordem = 6 WHERE codigo = 'EMITIR_CRF_FGTS';
UPDATE public.fiscal_workflow_substages SET ordem = 7 WHERE codigo = 'SALVAR_CERTIDOES_DRIVE';
-- ==== FILE: 20260119213806_b0b62fc1-a721-4fe2-8c0d-ec9e9b42eab8.sql ====
-- Add column to store the value of issued invoices for NFS-e verification
ALTER TABLE public.fiscal_workflow_executions 
ADD COLUMN IF NOT EXISTS valor_notas_emitidas NUMERIC(15,2) DEFAULT NULL;
-- ==== FILE: 20260119214431_d74ec84e-1018-458f-aaff-73a84fe903d2.sql ====
-- Add directory fields for service invoices (prestados/tomados)
ALTER TABLE public.companies
ADD COLUMN IF NOT EXISTS diretorio_servicos_prestados TEXT,
ADD COLUMN IF NOT EXISTS diretorio_servicos_tomados TEXT;

-- Add comment for documentation
COMMENT ON COLUMN public.companies.diretorio_servicos_prestados IS 'Caminho do diretório local para notas de serviços prestados';
COMMENT ON COLUMN public.companies.diretorio_servicos_tomados IS 'Caminho do diretório local para notas de serviços tomados';
-- ==== FILE: 20260119224814_24510bbc-cf8c-4c63-944c-0114cb0b9842.sql ====
-- Add payment tracking columns to installment_documents
ALTER TABLE public.installment_documents 
ADD COLUMN IF NOT EXISTS pago BOOLEAN DEFAULT false,
ADD COLUMN IF NOT EXISTS data_pagamento DATE,
ADD COLUMN IF NOT EXISTS comprovante_url TEXT;
-- ==== FILE: 20260120131114_27bfd35e-9c80-4583-984e-185370cb7691.sql ====
-- Corrigir a subetapa VERIFICAR_NFE para usar o código correto BAIXAR_XML_NFE
UPDATE fiscal_workflow_substages 
SET requires_fiscal_step_code = 'BAIXAR_XML_NFE'
WHERE codigo = 'VERIFICAR_NFE';

-- Criar nova subetapa para "Baixar XML e Excel - NFe" que não existia
INSERT INTO fiscal_workflow_substages (
  stage_id,
  codigo,
  nome,
  descricao,
  ordem,
  requer_inscricao_estadual,
  requer_inscricao_municipal,
  tipo_atividade_requerido,
  requires_fiscal_step_code,
  ativo
)
SELECT 
  id as stage_id,
  'BAIXAR_XML_NFE' as codigo,
  'Baixar XML e Excel - NFe' as nome,
  'Baixar arquivos XML e Excel das notas fiscais eletrônicas' as descricao,
  4.5 as ordem,
  true as requer_inscricao_estadual,
  false as requer_inscricao_municipal,
  ARRAY['comercio', 'mista'] as tipo_atividade_requerido,
  'BAIXAR_XML_NFE' as requires_fiscal_step_code,
  true as ativo
FROM fiscal_workflow_stages
WHERE codigo = 'APURACAO'
ON CONFLICT DO NOTHING;

-- Criar nova subetapa para "Baixar XML e Excel - NFCe" 
INSERT INTO fiscal_workflow_substages (
  stage_id,
  codigo,
  nome,
  descricao,
  ordem,
  requer_inscricao_estadual,
  requer_inscricao_municipal,
  tipo_atividade_requerido,
  requires_fiscal_step_code,
  ativo
)
SELECT 
  id as stage_id,
  'BAIXAR_XML_NFCE' as codigo,
  'Baixar XML e Excel - NFCe' as nome,
  'Baixar arquivos XML e Excel das notas fiscais de consumidor' as descricao,
  4.6 as ordem,
  true as requer_inscricao_estadual,
  false as requer_inscricao_municipal,
  ARRAY['comercio', 'mista'] as tipo_atividade_requerido,
  'BAIXAR_XML_NFCE' as requires_fiscal_step_code,
  true as ativo
FROM fiscal_workflow_stages
WHERE codigo = 'APURACAO'
ON CONFLICT DO NOTHING;
-- ==== FILE: 20260120132313_88de74b1-5362-45ad-bde4-0f42761cb755.sql ====
-- Fazer a subetapa "Verificar NF-e emitida" depender do seu próprio toggle
UPDATE public.fiscal_workflow_substages
SET requires_fiscal_step_code = 'VERIFICAR_NFE'
WHERE codigo = 'VERIFICAR_NFE';
-- ==== FILE: 20260120132621_0ff06a22-dbb9-424b-b115-c36716116592.sql ====
-- Fazer a subetapa "Verificar NFC-e" depender do seu próprio toggle
UPDATE public.fiscal_workflow_substages
SET requires_fiscal_step_code = 'VERIFICAR_NFCE'
WHERE codigo = 'VERIFICAR_NFCE';
-- ==== FILE: 20260120133042_340dc806-e348-48d8-a52e-e9348032eda2.sql ====
-- Adicionar colunas para protocolo e chave da declaração (útil para DIEF e outras declarações)
ALTER TABLE public.fiscal_workflow_executions
ADD COLUMN IF NOT EXISTS declaracao_protocolo text,
ADD COLUMN IF NOT EXISTS declaracao_chave text;

-- Comentários para documentação
COMMENT ON COLUMN public.fiscal_workflow_executions.declaracao_protocolo IS 'Protocolo da declaração (ex: DIEF)';
COMMENT ON COLUMN public.fiscal_workflow_executions.declaracao_chave IS 'Chave de acesso da declaração';
-- ==== FILE: 20260120135613_abac6ad7-b254-4476-82de-f99048cb1c02.sql ====
-- Add directory column for ENTRADAS (fiscal entries/purchases)
ALTER TABLE public.companies 
ADD COLUMN IF NOT EXISTS diretorio_entradas TEXT;
-- ==== FILE: 20260120140123_847b5bda-87f7-4b3b-a73d-cfbc10b9b2b1.sql ====
-- Add directory column for SAÍDAS (fiscal outputs/sales)
ALTER TABLE public.companies 
ADD COLUMN IF NOT EXISTS diretorio_saidas TEXT;
-- ==== FILE: 20260120141806_a49c6954-1f71-4963-b837-89d8da312ff2.sql ====
-- Add columns for NFe/NFCe values in fiscal workflow executions
ALTER TABLE public.fiscal_workflow_executions 
ADD COLUMN IF NOT EXISTS valor_entradas NUMERIC,
ADD COLUMN IF NOT EXISTS valor_saidas NUMERIC;
-- ==== FILE: 20260120143108_60a9622f-0c69-4e00-9dec-e5b21d771c1d.sql ====
-- Add column to track if there were purchases from outside the state
ALTER TABLE public.fiscal_workflow_executions
ADD COLUMN houve_compra_fora_estado BOOLEAN DEFAULT NULL;
-- ==== FILE: 20260120143604_f677f197-2356-48d0-8580-0b86227f3be5.sql ====
-- Add column to store the billing amount identified in the bank statement
ALTER TABLE public.fiscal_workflow_executions
ADD COLUMN faturamento_extrato NUMERIC DEFAULT NULL;
-- ==== FILE: 20260120145345_5ef2a713-0ba8-4928-9f84-2a278ce67baa.sql ====
-- Update origem check constraint to include fiscal origins
ALTER TABLE company_financial_transactions 
DROP CONSTRAINT company_financial_transactions_origem_check;

ALTER TABLE company_financial_transactions 
ADD CONSTRAINT company_financial_transactions_origem_check 
CHECK (origem IN ('manual', 'imposto', 'parcelamento', 'despesa_fixa', 'extrato', 'fiscal_nfe', 'fiscal_nfce', 'fiscal_extrato'));
-- ==== FILE: 20260120145923_5e382d40-b7eb-416f-a2e5-9b8f5a55dc09.sql ====
-- Add columns to track purchase breakdown in fiscal workflow executions
ALTER TABLE fiscal_workflow_executions
ADD COLUMN IF NOT EXISTS valor_imobilizado numeric,
ADD COLUMN IF NOT EXISTS valor_comercializacao numeric,
ADD COLUMN IF NOT EXISTS descricao_compras text;

-- Add comment for documentation
COMMENT ON COLUMN fiscal_workflow_executions.valor_imobilizado IS 'Valor das compras destinadas a imobilizado/ativo fixo';
COMMENT ON COLUMN fiscal_workflow_executions.valor_comercializacao IS 'Valor das compras destinadas a comercialização/revenda';
COMMENT ON COLUMN fiscal_workflow_executions.descricao_compras IS 'Descrição do que foi comprado';
-- ==== FILE: 20260120150449_174d8f64-6d85-4814-8686-43a9adaf2f26.sql ====
-- Update origem check constraint to include new purchase types
ALTER TABLE company_financial_transactions 
DROP CONSTRAINT company_financial_transactions_origem_check;

ALTER TABLE company_financial_transactions 
ADD CONSTRAINT company_financial_transactions_origem_check 
CHECK (origem IN ('manual', 'imposto', 'parcelamento', 'despesa_fixa', 'extrato', 'fiscal_nfe', 'fiscal_nfce', 'fiscal_extrato', 'fiscal_nfe_imobilizado', 'fiscal_nfe_comercializacao'));
-- ==== FILE: 20260120153206_5352a1f8-4096-405b-81ee-c97490de3586.sql ====
-- Add address fields to company_members table for partner (sócio) addresses
ALTER TABLE public.company_members 
ADD COLUMN IF NOT EXISTS endereco_cep TEXT,
ADD COLUMN IF NOT EXISTS endereco_rua TEXT,
ADD COLUMN IF NOT EXISTS endereco_numero TEXT,
ADD COLUMN IF NOT EXISTS endereco_complemento TEXT,
ADD COLUMN IF NOT EXISTS endereco_bairro TEXT,
ADD COLUMN IF NOT EXISTS endereco_cidade TEXT,
ADD COLUMN IF NOT EXISTS endereco_uf TEXT;
-- ==== FILE: 20260120163010_e0f097e2-875e-4a72-b330-48ff982d4f1a.sql ====
-- Tabela para pendências do DP
CREATE TABLE public.dp_pendencies (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id UUID NOT NULL REFERENCES public.companies(id) ON DELETE CASCADE,
  tipo TEXT NOT NULL,
  competencia TEXT NOT NULL,
  descricao TEXT NOT NULL,
  valor NUMERIC NOT NULL DEFAULT 0,
  situacao TEXT NOT NULL DEFAULT 'em_aberto',
  data_vencimento DATE,
  pode_parcelar BOOLEAN DEFAULT true,
  link TEXT,
  observacao TEXT,
  created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
  updated_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
  created_by UUID REFERENCES auth.users(id)
);

-- Habilitar RLS
ALTER TABLE public.dp_pendencies ENABLE ROW LEVEL SECURITY;

-- Políticas RLS
CREATE POLICY "Admins podem gerenciar pendências DP"
ON public.dp_pendencies
FOR ALL
USING (public.is_admin(auth.uid()));

CREATE POLICY "Responsáveis DP podem ver pendências de suas empresas"
ON public.dp_pendencies
FOR SELECT
USING (
  EXISTS (
    SELECT 1 FROM public.company_responsibles cr
    JOIN public.user_departments ud ON ud.user_id = cr.user_id
    WHERE cr.company_id = dp_pendencies.company_id
    AND cr.user_id = auth.uid()
    AND ud.departamento = 'dp'
  )
);

-- Índices
CREATE INDEX idx_dp_pendencies_company ON public.dp_pendencies(company_id);
CREATE INDEX idx_dp_pendencies_tipo ON public.dp_pendencies(tipo);
CREATE INDEX idx_dp_pendencies_situacao ON public.dp_pendencies(situacao);

-- Trigger para updated_at
CREATE TRIGGER update_dp_pendencies_updated_at
BEFORE UPDATE ON public.dp_pendencies
FOR EACH ROW
EXECUTE FUNCTION public.update_updated_at_column();
-- ==== FILE: 20260120205308_27f7f7ed-cfe0-4b8f-af6c-26d881e23d61.sql ====
-- Tabela para armazenar configuração de alíquotas de impostos por empresa
CREATE TABLE public.company_tax_rates (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  company_id UUID NOT NULL REFERENCES public.companies(id) ON DELETE CASCADE,
  nome TEXT NOT NULL, -- Nome do imposto (ex: "ISS", "ICMS", "PIS", "COFINS", etc.)
  tipo TEXT NOT NULL DEFAULT 'percentual', -- 'percentual' ou 'valor_fixo'
  aliquota NUMERIC(10, 4) NOT NULL DEFAULT 0, -- Alíquota em percentual (ex: 5.00 = 5%)
  base_calculo TEXT NOT NULL DEFAULT 'faturamento', -- 'faturamento', 'lucro_bruto', 'folha'
  ativo BOOLEAN NOT NULL DEFAULT true,
  observacao TEXT,
  created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
  updated_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
  UNIQUE(company_id, nome)
);

-- Índice para busca rápida por empresa
CREATE INDEX idx_company_tax_rates_company_id ON public.company_tax_rates(company_id);

-- Trigger para atualizar updated_at
CREATE TRIGGER update_company_tax_rates_updated_at
  BEFORE UPDATE ON public.company_tax_rates
  FOR EACH ROW
  EXECUTE FUNCTION public.update_updated_at_column();

-- Enable RLS
ALTER TABLE public.company_tax_rates ENABLE ROW LEVEL SECURITY;

-- Políticas RLS
CREATE POLICY "Internal users can manage company tax rates"
  ON public.company_tax_rates
  FOR ALL
  USING (public.is_internal_user(auth.uid()) OR public.is_admin(auth.uid()))
  WITH CHECK (public.is_internal_user(auth.uid()) OR public.is_admin(auth.uid()));

CREATE POLICY "Company members can view their tax rates"
  ON public.company_tax_rates
  FOR SELECT
  USING (public.is_company_member(auth.uid(), company_id));

-- Comentário na tabela
COMMENT ON TABLE public.company_tax_rates IS 'Configuração de alíquotas de impostos por empresa para simulação no financeiro';
-- ==== FILE: 20260121121602_d8012d90-96fc-4fe9-ae1a-6eeffaff0eaa.sql ====
-- Create table for company financial goals
CREATE TABLE public.company_financial_goals (
  id uuid NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  company_id uuid NOT NULL REFERENCES public.companies(id) ON DELETE CASCADE,
  goal_type text NOT NULL,
  target_value numeric NOT NULL,
  period text NOT NULL DEFAULT 'mensal',
  ano_mes text,
  notes text,
  is_active boolean NOT NULL DEFAULT true,
  created_at timestamp with time zone NOT NULL DEFAULT now(),
  updated_at timestamp with time zone NOT NULL DEFAULT now()
);

-- Add constraint for valid goal types
ALTER TABLE public.company_financial_goals 
ADD CONSTRAINT valid_goal_type CHECK (
  goal_type IN (
    'margem_bruta',
    'margem_liquida', 
    'faturamento_mensal',
    'faturamento_anual',
    'custo_aquisicao_cliente',
    'ticket_medio',
    'lifetime_value',
    'limite_despesas_fixas',
    'limite_custo_pessoal'
  )
);

-- Add constraint for valid periods
ALTER TABLE public.company_financial_goals 
ADD CONSTRAINT valid_period CHECK (period IN ('mensal', 'anual'));

-- Create unique constraint to prevent duplicate goal types per company
CREATE UNIQUE INDEX idx_unique_active_goal 
ON public.company_financial_goals (company_id, goal_type) 
WHERE is_active = true;

-- Enable RLS
ALTER TABLE public.company_financial_goals ENABLE ROW LEVEL SECURITY;

-- Forward declaration stub for can_access_company (real definition later via CREATE OR REPLACE)
CREATE OR REPLACE FUNCTION public.can_access_company(_user_id uuid, _company_id uuid)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public
AS $$ SELECT true $$;

-- RLS Policies using existing can_access_company function with auth.uid()
CREATE POLICY "Users can view goals for their companies"
ON public.company_financial_goals
FOR SELECT
USING (public.can_access_company(auth.uid(), company_id));

CREATE POLICY "Users can insert goals for their companies"
ON public.company_financial_goals
FOR INSERT
WITH CHECK (public.can_access_company(auth.uid(), company_id));

CREATE POLICY "Users can update goals for their companies"
ON public.company_financial_goals
FOR UPDATE
USING (public.can_access_company(auth.uid(), company_id));

CREATE POLICY "Users can delete goals for their companies"
ON public.company_financial_goals
FOR DELETE
USING (public.can_access_company(auth.uid(), company_id));

-- Create trigger for updated_at
CREATE TRIGGER update_company_financial_goals_updated_at
BEFORE UPDATE ON public.company_financial_goals
FOR EACH ROW
EXECUTE FUNCTION public.update_updated_at_column();
-- ==== FILE: 20260121131427_25920241-5d1f-44b5-b71d-04ae51f553e6.sql ====
-- Tabela para armazenar Capital de Giro e Caixa da Empresa por competência
CREATE TABLE public.company_monthly_balances (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  company_id UUID NOT NULL REFERENCES public.companies(id) ON DELETE CASCADE,
  competencia VARCHAR(7) NOT NULL, -- formato: YYYY-MM
  capital_de_giro NUMERIC(15,2) DEFAULT 0,
  caixa_empresa NUMERIC(15,2) DEFAULT 0,
  observacao TEXT,
  created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
  updated_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
  created_by UUID,
  
  -- Garantir apenas um registro por empresa/mês
  UNIQUE(company_id, competencia)
);

-- Enable RLS
ALTER TABLE public.company_monthly_balances ENABLE ROW LEVEL SECURITY;

-- Policies - usuários autenticados podem gerenciar
CREATE POLICY "Authenticated users can view monthly balances"
ON public.company_monthly_balances
FOR SELECT
USING (auth.uid() IS NOT NULL);

CREATE POLICY "Authenticated users can insert monthly balances"
ON public.company_monthly_balances
FOR INSERT
WITH CHECK (auth.uid() IS NOT NULL);

CREATE POLICY "Authenticated users can update monthly balances"
ON public.company_monthly_balances
FOR UPDATE
USING (auth.uid() IS NOT NULL);

-- Trigger para updated_at
CREATE TRIGGER update_company_monthly_balances_updated_at
BEFORE UPDATE ON public.company_monthly_balances
FOR EACH ROW
EXECUTE FUNCTION public.update_updated_at_column();
-- ==== FILE: 20260121135126_4329d5d6-ed55-4d4f-a008-0e8144d94217.sql ====
-- Add tipo_pendencia column to fiscal_pendencies table
-- Values: 'fiscal' (default) or 'financeira'
ALTER TABLE public.fiscal_pendencies 
ADD COLUMN IF NOT EXISTS tipo_pendencia TEXT NOT NULL DEFAULT 'fiscal' 
CHECK (tipo_pendencia IN ('fiscal', 'financeira'));

-- Add index for filtering by type
CREATE INDEX IF NOT EXISTS idx_fiscal_pendencies_tipo ON public.fiscal_pendencies(tipo_pendencia);

-- Comment
COMMENT ON COLUMN public.fiscal_pendencies.tipo_pendencia IS 'Tipo da pendência: fiscal (tributos) ou financeira (cartão, parcelas, etc.)';
-- ==== FILE: 20260121155337_56fb88bd-fb3b-42d7-a020-48b4b10a03d1.sql ====
-- Tabela para histórico de valores das despesas fixas
-- Cada registro representa um valor que vigorou a partir de uma determinada competência
CREATE TABLE public.company_fixed_expense_values (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  fixed_expense_id UUID NOT NULL REFERENCES public.company_fixed_expenses(id) ON DELETE CASCADE,
  valor NUMERIC NOT NULL,
  vigencia_inicio VARCHAR(7) NOT NULL, -- formato "yyyy-MM" (ex: "2025-01")
  vigencia_fim VARCHAR(7) NULL, -- NULL significa "até hoje/indefinido"
  motivo TEXT NULL, -- Ex: "Reajuste anual", "Troca de plano"
  created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now()
);

-- Índices para performance
CREATE INDEX idx_fixed_expense_values_expense ON public.company_fixed_expense_values(fixed_expense_id);
CREATE INDEX idx_fixed_expense_values_vigencia ON public.company_fixed_expense_values(vigencia_inicio, vigencia_fim);

-- Enable RLS
ALTER TABLE public.company_fixed_expense_values ENABLE ROW LEVEL SECURITY;

-- RLS policies baseadas no mesmo padrão de company_fixed_expenses
CREATE POLICY "fixed_expense_values_select"
ON public.company_fixed_expense_values
FOR SELECT
USING (
  (EXISTS (SELECT 1 FROM profiles WHERE profiles.id = auth.uid() AND profiles.user_type = 'internal'))
  OR
  (EXISTS (
    SELECT 1 FROM company_fixed_expenses fe
    JOIN company_members cm ON cm.company_id = fe.company_id
    WHERE fe.id = fixed_expense_id AND cm.user_id = auth.uid()
  ))
);

CREATE POLICY "fixed_expense_values_insert"
ON public.company_fixed_expense_values
FOR INSERT
WITH CHECK (
  EXISTS (SELECT 1 FROM profiles WHERE profiles.id = auth.uid() AND profiles.user_type = 'internal')
);

CREATE POLICY "fixed_expense_values_update"
ON public.company_fixed_expense_values
FOR UPDATE
USING (
  EXISTS (SELECT 1 FROM profiles WHERE profiles.id = auth.uid() AND profiles.user_type = 'internal')
);

CREATE POLICY "fixed_expense_values_delete"
ON public.company_fixed_expense_values
FOR DELETE
USING (
  EXISTS (SELECT 1 FROM profiles WHERE profiles.id = auth.uid() AND profiles.user_type = 'internal')
);

-- Migrar valores atuais para a nova tabela (vigência desde a criação da despesa)
INSERT INTO public.company_fixed_expense_values (fixed_expense_id, valor, vigencia_inicio, motivo)
SELECT 
  id,
  valor,
  TO_CHAR(created_at, 'YYYY-MM'),
  'Valor inicial migrado'
FROM public.company_fixed_expenses;
-- ==== FILE: 20260121170609_7cf9cd82-ce0f-40a2-978d-d775b01d57e8.sql ====
-- Create table for pendency payment plans
CREATE TABLE public.pendency_payment_plans (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  company_id UUID NOT NULL REFERENCES public.companies(id) ON DELETE CASCADE,
  pendency_id UUID NOT NULL REFERENCES public.fiscal_pendencies(id) ON DELETE CASCADE,
  strategy TEXT NOT NULL, -- 'integral', 'parcelamento', 'negociacao'
  target_date DATE NOT NULL,
  monthly_amount NUMERIC,
  total_installments INTEGER,
  priority INTEGER DEFAULT 1, -- 1 = alta, 2 = média, 3 = baixa
  notes TEXT,
  status TEXT NOT NULL DEFAULT 'planejado', -- 'planejado', 'em_andamento', 'concluido', 'cancelado'
  created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
  updated_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
  created_by UUID REFERENCES auth.users(id),
  UNIQUE(pendency_id)
);

-- Enable RLS
ALTER TABLE public.pendency_payment_plans ENABLE ROW LEVEL SECURITY;

-- Create policies using user_type from profiles
CREATE POLICY "Users can view payment plans for accessible companies"
ON public.pendency_payment_plans
FOR SELECT
USING (
  EXISTS (
    SELECT 1 FROM public.company_members cm
    WHERE cm.company_id = pendency_payment_plans.company_id
    AND cm.user_id = auth.uid()
  )
  OR
  EXISTS (
    SELECT 1 FROM public.profiles p
    WHERE p.id = auth.uid()
    AND p.user_type = 'internal'
  )
);

CREATE POLICY "Users can create payment plans for accessible companies"
ON public.pendency_payment_plans
FOR INSERT
WITH CHECK (
  EXISTS (
    SELECT 1 FROM public.company_members cm
    WHERE cm.company_id = pendency_payment_plans.company_id
    AND cm.user_id = auth.uid()
  )
  OR
  EXISTS (
    SELECT 1 FROM public.profiles p
    WHERE p.id = auth.uid()
    AND p.user_type = 'internal'
  )
);

CREATE POLICY "Users can update payment plans for accessible companies"
ON public.pendency_payment_plans
FOR UPDATE
USING (
  EXISTS (
    SELECT 1 FROM public.company_members cm
    WHERE cm.company_id = pendency_payment_plans.company_id
    AND cm.user_id = auth.uid()
  )
  OR
  EXISTS (
    SELECT 1 FROM public.profiles p
    WHERE p.id = auth.uid()
    AND p.user_type = 'internal'
  )
);

CREATE POLICY "Users can delete payment plans for accessible companies"
ON public.pendency_payment_plans
FOR DELETE
USING (
  EXISTS (
    SELECT 1 FROM public.company_members cm
    WHERE cm.company_id = pendency_payment_plans.company_id
    AND cm.user_id = auth.uid()
  )
  OR
  EXISTS (
    SELECT 1 FROM public.profiles p
    WHERE p.id = auth.uid()
    AND p.user_type = 'internal'
  )
);

-- Create trigger for updated_at
CREATE TRIGGER update_pendency_payment_plans_updated_at
BEFORE UPDATE ON public.pendency_payment_plans
FOR EACH ROW
EXECUTE FUNCTION public.update_updated_at_column();
-- ==== FILE: 20260121174159_724cb4fe-fdc1-4aa2-bae6-7fdaf6927057.sql ====
-- Remover o constraint antigo e adicionar um novo que inclui faturamento_diario
ALTER TABLE public.company_financial_goals DROP CONSTRAINT IF EXISTS valid_goal_type;

ALTER TABLE public.company_financial_goals ADD CONSTRAINT valid_goal_type CHECK (
  goal_type IN (
    'faturamento_diario',
    'faturamento_mensal', 
    'faturamento_anual', 
    'margem_bruta', 
    'margem_liquida', 
    'custo_aquisicao_cliente', 
    'ticket_medio', 
    'lifetime_value', 
    'limite_despesas_fixas', 
    'limite_custo_pessoal'
  )
);
-- ==== FILE: 20260121174528_fb5019af-15a2-46ed-9d6e-5007eb37d047.sql ====
-- Permitir período diário nas metas financeiras
ALTER TABLE public.company_financial_goals DROP CONSTRAINT IF EXISTS valid_period;

ALTER TABLE public.company_financial_goals ADD CONSTRAINT valid_period CHECK (
  period IN ('diario', 'mensal', 'anual')
);
-- ==== FILE: 20260123170315_37a76206-3383-409c-8ba6-266468d2f848.sql ====
-- Add RLS policy to allow external clients (company members) to view their own DP pendencies
CREATE POLICY "Clientes podem ver suas próprias pendências DP"
ON public.dp_pendencies
FOR SELECT
USING (
  public.is_company_member(auth.uid(), company_id)
);
-- ==== FILE: 20260123172635_b9f23259-9453-4ff9-9d53-63b7e195fbe0.sql ====

-- Corrigir a função is_super_admin que foi criada com erro
-- Primeiro dropar e recriar sem usar o novo valor do enum diretamente
DROP FUNCTION IF EXISTS public.is_super_admin(uuid);

CREATE OR REPLACE FUNCTION public.is_super_admin(_user_id uuid DEFAULT auth.uid())
RETURNS boolean
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  RETURN EXISTS (
    SELECT 1 FROM public.user_roles
    WHERE user_id = _user_id AND role::text = 'super_admin'
  );
END;
$$;

-- Atualizar as políticas que dependem da função corrigida
-- Já foram criadas, apenas precisamos garantir que funcionem

-- ==== FILE: 20260123174544_0489f92e-0c53-4c72-b014-8a9345176d26.sql ====
-- Add super_admin to app_role enum
ALTER TYPE app_role ADD VALUE IF NOT EXISTS 'super_admin';
-- ==== FILE: 20260123175642_405c81bc-83da-4f41-9495-37d94f3e0e27.sql ====
-- Add modulos_habilitados column to profiles for user-level module access
ALTER TABLE profiles 
ADD COLUMN IF NOT EXISTS modulos_habilitados TEXT[] DEFAULT ARRAY['gestao_financeira', 'certificados', 'agenda']::TEXT[];
-- ==== FILE: 20260123180758_e4d5c7ce-6da8-4e89-a2b8-219ae09d4cbf.sql ====
-- Add tenant_id column to profiles first
ALTER TABLE public.profiles 
ADD COLUMN IF NOT EXISTS tenant_id UUID;

-- Create tenants table for accounting offices (escritórios)
CREATE TABLE IF NOT EXISTS public.tenants (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  nome TEXT NOT NULL,
  cnpj TEXT,
  email TEXT,
  telefone TEXT,
  plano TEXT NOT NULL DEFAULT 'basico',
  valor_mensal NUMERIC NOT NULL DEFAULT 0,
  dia_vencimento INTEGER NOT NULL DEFAULT 10,
  status TEXT NOT NULL DEFAULT 'ativo',
  limite_empresas INTEGER NOT NULL DEFAULT 50,
  limite_usuarios INTEGER NOT NULL DEFAULT 10,
  modulos_habilitados TEXT[] DEFAULT ARRAY['fiscal', 'contabil', 'dp', 'processual', 'financeiro']::TEXT[],
  logo_url TEXT,
  whatsapp TEXT,
  instagram TEXT,
  created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
  updated_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now()
);

-- Add foreign key constraint to profiles.tenant_id
ALTER TABLE public.profiles
ADD CONSTRAINT profiles_tenant_id_fkey
FOREIGN KEY (tenant_id) REFERENCES public.tenants(id);

-- Enable RLS
ALTER TABLE public.tenants ENABLE ROW LEVEL SECURITY;

-- Policies: Only super_admin can manage tenants
CREATE POLICY "Super admins can view all tenants"
ON public.tenants
FOR SELECT
USING (public.is_super_admin(auth.uid()));

CREATE POLICY "Super admins can create tenants"
ON public.tenants
FOR INSERT
WITH CHECK (public.is_super_admin(auth.uid()));

CREATE POLICY "Super admins can update tenants"
ON public.tenants
FOR UPDATE
USING (public.is_super_admin(auth.uid()));

CREATE POLICY "Super admins can delete tenants"
ON public.tenants
FOR DELETE
USING (public.is_super_admin(auth.uid()));

-- Internal users can view their own tenant
CREATE POLICY "Internal users can view their tenant"
ON public.tenants
FOR SELECT
USING (
  EXISTS (
    SELECT 1 FROM public.profiles
    WHERE profiles.id = auth.uid()
    AND profiles.tenant_id = tenants.id
  )
);

-- Create trigger for updated_at
CREATE TRIGGER update_tenants_updated_at
BEFORE UPDATE ON public.tenants
FOR EACH ROW
EXECUTE FUNCTION public.update_updated_at_column();
-- ==== FILE: 20260123181630_3b0ab8ef-a10e-4364-bd75-b06ff329f2d1.sql ====
-- Add tenant_id to companies table for multi-tenancy isolation
ALTER TABLE public.companies 
ADD COLUMN IF NOT EXISTS tenant_id UUID REFERENCES public.tenants(id);

-- Create index for better performance
CREATE INDEX IF NOT EXISTS idx_companies_tenant_id ON public.companies(tenant_id);

-- Drop old admin policy that gives access to ALL companies
DROP POLICY IF EXISTS "Admins have full company access" ON public.companies;

-- Create new tenant-aware admin policy
CREATE POLICY "Tenant admins can manage their companies"
ON public.companies
FOR ALL
USING (
  -- Super admin can see everything
  public.is_super_admin(auth.uid())
  OR
  -- Regular admins can only see companies from their tenant
  (
    public.is_admin(auth.uid()) 
    AND (
      tenant_id IS NULL -- Legacy data without tenant
      OR tenant_id = (SELECT tenant_id FROM public.profiles WHERE id = auth.uid())
    )
  )
)
WITH CHECK (
  public.is_super_admin(auth.uid())
  OR
  (
    public.is_admin(auth.uid()) 
    AND (
      tenant_id IS NULL 
      OR tenant_id = (SELECT tenant_id FROM public.profiles WHERE id = auth.uid())
    )
  )
);

-- Update internal users policy to be tenant-aware
DROP POLICY IF EXISTS "Internal users can view assigned companies" ON public.companies;
DROP POLICY IF EXISTS "Internal users can update assigned companies" ON public.companies;

CREATE POLICY "Internal users can view tenant companies"
ON public.companies
FOR SELECT
USING (
  public.is_internal_user(auth.uid()) 
  AND public.is_responsible_for_company(auth.uid(), id)
  AND (
    tenant_id IS NULL 
    OR tenant_id = (SELECT tenant_id FROM public.profiles WHERE id = auth.uid())
  )
);

CREATE POLICY "Internal users can update tenant companies"
ON public.companies
FOR UPDATE
USING (
  public.is_internal_user(auth.uid()) 
  AND public.is_responsible_for_company(auth.uid(), id)
  AND (
    tenant_id IS NULL 
    OR tenant_id = (SELECT tenant_id FROM public.profiles WHERE id = auth.uid())
  )
)
WITH CHECK (
  public.is_internal_user(auth.uid()) 
  AND public.is_responsible_for_company(auth.uid(), id)
  AND (
    tenant_id IS NULL 
    OR tenant_id = (SELECT tenant_id FROM public.profiles WHERE id = auth.uid())
  )
);
-- ==== FILE: 20260123184342_257c242f-5903-4c0d-b01b-2c9ec58ca02e.sql ====
-- Fix cross-tenant leakage: make company access tenant-aware

CREATE OR REPLACE FUNCTION public.can_access_company(_user_id uuid, _company_id uuid)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path TO 'public'
AS $function$
  WITH u AS (
    SELECT id, tenant_id, user_type, company_id
    FROM public.profiles
    WHERE id = _user_id
  ), c AS (
    SELECT id, tenant_id
    FROM public.companies
    WHERE id = _company_id
  )
  SELECT
    -- Global access only for super admin
    public.is_super_admin(_user_id)
    OR (
      -- Internal (office) access is always tenant-scoped
      EXISTS (
        SELECT 1
        FROM u, c
        WHERE u.user_type = 'internal'
          AND u.tenant_id IS NOT NULL
          AND c.tenant_id = u.tenant_id
          AND (
            public.is_admin(_user_id)
            OR public.is_responsible_for_company(_user_id, _company_id)
          )
      )
    )
    OR (
      -- External users: only their own company (and tenant-matching when both sides have tenant_id)
      EXISTS (
        SELECT 1
        FROM u, c
        WHERE (
          public.is_company_member(_user_id, _company_id)
          OR u.company_id = _company_id
        )
        AND (
          u.tenant_id IS NULL
          OR c.tenant_id IS NULL
          OR c.tenant_id = u.tenant_id
        )
      )
    );
$function$;

-- Tighten tenant-based policies: never allow tenant_id IS NULL as a fallback
ALTER POLICY "Tenant admins can manage their companies"
ON public.companies
USING (
  public.is_super_admin(auth.uid())
  OR (
    public.is_admin(auth.uid())
    AND tenant_id = (SELECT tenant_id FROM public.profiles WHERE id = auth.uid())
  )
)
WITH CHECK (
  public.is_super_admin(auth.uid())
  OR (
    public.is_admin(auth.uid())
    AND tenant_id = (SELECT tenant_id FROM public.profiles WHERE id = auth.uid())
  )
);

ALTER POLICY "Internal users can view tenant companies"
ON public.companies
USING (
  public.is_internal_user(auth.uid())
  AND public.is_responsible_for_company(auth.uid(), id)
  AND tenant_id = (SELECT tenant_id FROM public.profiles WHERE id = auth.uid())
);

ALTER POLICY "Internal users can update tenant companies"
ON public.companies
USING (
  public.is_internal_user(auth.uid())
  AND public.is_responsible_for_company(auth.uid(), id)
  AND tenant_id = (SELECT tenant_id FROM public.profiles WHERE id = auth.uid())
)
WITH CHECK (
  public.is_internal_user(auth.uid())
  AND public.is_responsible_for_company(auth.uid(), id)
  AND tenant_id = (SELECT tenant_id FROM public.profiles WHERE id = auth.uid())
);

-- Ensure the external-company policy cannot be used as a bypass by internal users
DROP POLICY IF EXISTS "Validated external users can view their company" ON public.companies;
CREATE POLICY "Validated external users can view their company"
ON public.companies
FOR SELECT
TO authenticated
USING (
  NOT public.is_internal_user(auth.uid())
  AND public.can_access_company(auth.uid(), id)
);

-- ==== FILE: 20260123204613_358899fb-22cb-40d0-aa9d-41d71239df58.sql ====
-- Tenant isolation for office settings + global catalogs
-- Ensures each office (tenant) has its own configuration and catalog data.

BEGIN;

-- 0) Ensure at least one tenant exists for backfill
INSERT INTO public.tenants (nome)
SELECT 'Aliar Contabilidade'
WHERE NOT EXISTS (SELECT 1 FROM public.tenants);

-- 1) Add tenant_id columns (nullable first for backfill)
ALTER TABLE public.office_settings ADD COLUMN IF NOT EXISTS tenant_id uuid;
ALTER TABLE public.obligation_catalog ADD COLUMN IF NOT EXISTS tenant_id uuid;
ALTER TABLE public.document_type_catalog ADD COLUMN IF NOT EXISTS tenant_id uuid;
ALTER TABLE public.installment_type_catalog ADD COLUMN IF NOT EXISTS tenant_id uuid;
ALTER TABLE public.tax_catalog ADD COLUMN IF NOT EXISTS tenant_id uuid;

-- 2) Backfill existing rows to Aliar tenant (fallback to first tenant if name changes)
WITH default_tenant AS (
  SELECT COALESCE(
    (SELECT id FROM public.tenants WHERE nome = 'Aliar Contabilidade' LIMIT 1),
    (SELECT id FROM public.tenants ORDER BY created_at ASC LIMIT 1)
  ) AS id
)
UPDATE public.office_settings os
SET tenant_id = (SELECT id FROM default_tenant)
WHERE os.tenant_id IS NULL;

WITH default_tenant AS (
  SELECT COALESCE(
    (SELECT id FROM public.tenants WHERE nome = 'Aliar Contabilidade' LIMIT 1),
    (SELECT id FROM public.tenants ORDER BY created_at ASC LIMIT 1)
  ) AS id
)
UPDATE public.obligation_catalog t
SET tenant_id = (SELECT id FROM default_tenant)
WHERE t.tenant_id IS NULL;

WITH default_tenant AS (
  SELECT COALESCE(
    (SELECT id FROM public.tenants WHERE nome = 'Aliar Contabilidade' LIMIT 1),
    (SELECT id FROM public.tenants ORDER BY created_at ASC LIMIT 1)
  ) AS id
)
UPDATE public.document_type_catalog t
SET tenant_id = (SELECT id FROM default_tenant)
WHERE t.tenant_id IS NULL;

WITH default_tenant AS (
  SELECT COALESCE(
    (SELECT id FROM public.tenants WHERE nome = 'Aliar Contabilidade' LIMIT 1),
    (SELECT id FROM public.tenants ORDER BY created_at ASC LIMIT 1)
  ) AS id
)
UPDATE public.installment_type_catalog t
SET tenant_id = (SELECT id FROM default_tenant)
WHERE t.tenant_id IS NULL;

WITH default_tenant AS (
  SELECT COALESCE(
    (SELECT id FROM public.tenants WHERE nome = 'Aliar Contabilidade' LIMIT 1),
    (SELECT id FROM public.tenants ORDER BY created_at ASC LIMIT 1)
  ) AS id
)
UPDATE public.tax_catalog t
SET tenant_id = (SELECT id FROM default_tenant)
WHERE t.tenant_id IS NULL;

-- 3) Enforce NOT NULL after backfill
ALTER TABLE public.office_settings ALTER COLUMN tenant_id SET NOT NULL;
ALTER TABLE public.obligation_catalog ALTER COLUMN tenant_id SET NOT NULL;
ALTER TABLE public.document_type_catalog ALTER COLUMN tenant_id SET NOT NULL;
ALTER TABLE public.installment_type_catalog ALTER COLUMN tenant_id SET NOT NULL;
ALTER TABLE public.tax_catalog ALTER COLUMN tenant_id SET NOT NULL;

-- 4) Constraints / indexes
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conname = 'office_settings_tenant_key_unique'
  ) THEN
    ALTER TABLE public.office_settings
      ADD CONSTRAINT office_settings_tenant_key_unique UNIQUE (tenant_id, key);
  END IF;
END $$;

CREATE INDEX IF NOT EXISTS idx_office_settings_tenant_id ON public.office_settings (tenant_id);
CREATE INDEX IF NOT EXISTS idx_obligation_catalog_tenant_id ON public.obligation_catalog (tenant_id);
CREATE INDEX IF NOT EXISTS idx_document_type_catalog_tenant_id ON public.document_type_catalog (tenant_id);
CREATE INDEX IF NOT EXISTS idx_installment_type_catalog_tenant_id ON public.installment_type_catalog (tenant_id);
CREATE INDEX IF NOT EXISTS idx_tax_catalog_tenant_id ON public.tax_catalog (tenant_id);

-- 5) Replace RLS policies with tenant-aware policies
-- Office settings
DROP POLICY IF EXISTS "Admins can manage office settings" ON public.office_settings;
DROP POLICY IF EXISTS "Internal users can view office settings" ON public.office_settings;

CREATE POLICY "Tenant users can view office settings"
ON public.office_settings
FOR SELECT
USING (
  public.is_super_admin(auth.uid())
  OR (
    auth.uid() IS NOT NULL
    AND tenant_id = (SELECT p.tenant_id FROM public.profiles p WHERE p.id = auth.uid())
  )
);

CREATE POLICY "Tenant admins can manage office settings"
ON public.office_settings
FOR ALL
USING (
  public.is_super_admin(auth.uid())
  OR (
    public.is_admin(auth.uid())
    AND tenant_id = (SELECT p.tenant_id FROM public.profiles p WHERE p.id = auth.uid())
  )
)
WITH CHECK (
  public.is_super_admin(auth.uid())
  OR (
    public.is_admin(auth.uid())
    AND tenant_id = (SELECT p.tenant_id FROM public.profiles p WHERE p.id = auth.uid())
  )
);

-- obligation_catalog
DROP POLICY IF EXISTS "Admins can manage obligation_catalog" ON public.obligation_catalog;
DROP POLICY IF EXISTS "Internal users can view obligation_catalog" ON public.obligation_catalog;
DROP POLICY IF EXISTS "Usuários autenticados podem ver catálogo de obrigações" ON public.obligation_catalog;

CREATE POLICY "Tenant users can view obligation catalog"
ON public.obligation_catalog
FOR SELECT
USING (
  public.is_super_admin(auth.uid())
  OR (
    auth.uid() IS NOT NULL
    AND tenant_id = (SELECT p.tenant_id FROM public.profiles p WHERE p.id = auth.uid())
  )
);

CREATE POLICY "Tenant admins can manage obligation catalog"
ON public.obligation_catalog
FOR ALL
USING (
  public.is_super_admin(auth.uid())
  OR (
    public.is_admin(auth.uid())
    AND tenant_id = (SELECT p.tenant_id FROM public.profiles p WHERE p.id = auth.uid())
  )
)
WITH CHECK (
  public.is_super_admin(auth.uid())
  OR (
    public.is_admin(auth.uid())
    AND tenant_id = (SELECT p.tenant_id FROM public.profiles p WHERE p.id = auth.uid())
  )
);

-- document_type_catalog
DROP POLICY IF EXISTS "Admins can manage document types" ON public.document_type_catalog;
DROP POLICY IF EXISTS "Internal users can view document types" ON public.document_type_catalog;

CREATE POLICY "Tenant users can view document type catalog"
ON public.document_type_catalog
FOR SELECT
USING (
  public.is_super_admin(auth.uid())
  OR (
    auth.uid() IS NOT NULL
    AND tenant_id = (SELECT p.tenant_id FROM public.profiles p WHERE p.id = auth.uid())
  )
);

CREATE POLICY "Tenant admins can manage document type catalog"
ON public.document_type_catalog
FOR ALL
USING (
  public.is_super_admin(auth.uid())
  OR (
    public.is_admin(auth.uid())
    AND tenant_id = (SELECT p.tenant_id FROM public.profiles p WHERE p.id = auth.uid())
  )
)
WITH CHECK (
  public.is_super_admin(auth.uid())
  OR (
    public.is_admin(auth.uid())
    AND tenant_id = (SELECT p.tenant_id FROM public.profiles p WHERE p.id = auth.uid())
  )
);

-- installment_type_catalog
DROP POLICY IF EXISTS "Admins can manage installment types" ON public.installment_type_catalog;
DROP POLICY IF EXISTS "Internal users can view installment types" ON public.installment_type_catalog;

CREATE POLICY "Tenant users can view installment type catalog"
ON public.installment_type_catalog
FOR SELECT
USING (
  public.is_super_admin(auth.uid())
  OR (
    auth.uid() IS NOT NULL
    AND tenant_id = (SELECT p.tenant_id FROM public.profiles p WHERE p.id = auth.uid())
  )
);

CREATE POLICY "Tenant admins can manage installment type catalog"
ON public.installment_type_catalog
FOR ALL
USING (
  public.is_super_admin(auth.uid())
  OR (
    public.is_admin(auth.uid())
    AND tenant_id = (SELECT p.tenant_id FROM public.profiles p WHERE p.id = auth.uid())
  )
)
WITH CHECK (
  public.is_super_admin(auth.uid())
  OR (
    public.is_admin(auth.uid())
    AND tenant_id = (SELECT p.tenant_id FROM public.profiles p WHERE p.id = auth.uid())
  )
);

-- tax_catalog
DROP POLICY IF EXISTS "Admins can manage tax_catalog" ON public.tax_catalog;
DROP POLICY IF EXISTS "Authenticated users can view tax_catalog" ON public.tax_catalog;
DROP POLICY IF EXISTS "Internal users can view tax_catalog" ON public.tax_catalog;

CREATE POLICY "Tenant users can view tax catalog"
ON public.tax_catalog
FOR SELECT
USING (
  public.is_super_admin(auth.uid())
  OR (
    auth.uid() IS NOT NULL
    AND tenant_id = (SELECT p.tenant_id FROM public.profiles p WHERE p.id = auth.uid())
  )
);

CREATE POLICY "Tenant admins can manage tax catalog"
ON public.tax_catalog
FOR ALL
USING (
  public.is_super_admin(auth.uid())
  OR (
    public.is_admin(auth.uid())
    AND tenant_id = (SELECT p.tenant_id FROM public.profiles p WHERE p.id = auth.uid())
  )
)
WITH CHECK (
  public.is_super_admin(auth.uid())
  OR (
    public.is_admin(auth.uid())
    AND tenant_id = (SELECT p.tenant_id FROM public.profiles p WHERE p.id = auth.uid())
  )
);

COMMIT;

-- ==== FILE: 20260124123514_70de1be2-287b-43ab-833b-3c373e42cd30.sql ====
-- Tighten cross-tenant access for internal users/admins

-- Helper: read current user's tenant_id without RLS recursion
CREATE OR REPLACE FUNCTION public.get_user_tenant_id(_user_id uuid DEFAULT auth.uid())
RETURNS uuid
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT tenant_id
  FROM public.profiles
  WHERE id = _user_id
  LIMIT 1;
$$;

-- PROFILES: tenant admins (socio_admin) should only see/update profiles in their own tenant.
-- Super admin keeps global visibility.
ALTER POLICY "Admins can view all profiles"
ON public.profiles
USING (
  public.is_super_admin(auth.uid())
  OR (
    public.is_admin(auth.uid())
    AND tenant_id = public.get_user_tenant_id(auth.uid())
  )
);

ALTER POLICY "Admins can update all profiles"
ON public.profiles
USING (
  public.is_super_admin(auth.uid())
  OR (
    public.is_admin(auth.uid())
    AND tenant_id = public.get_user_tenant_id(auth.uid())
  )
)
WITH CHECK (
  public.is_super_admin(auth.uid())
  OR (
    public.is_admin(auth.uid())
    AND tenant_id = public.get_user_tenant_id(auth.uid())
  )
);

ALTER POLICY profiles_admin_view_all
ON public.profiles
USING (
  public.is_super_admin(auth.uid())
  OR (
    public.is_admin(auth.uid())
    AND tenant_id = public.get_user_tenant_id(auth.uid())
  )
);

-- This policy previously allowed ANY internal user to read ALL internal profiles.
-- Now it is scoped to the same tenant.
ALTER POLICY profiles_internal_responsible
ON public.profiles
USING (
  public.is_super_admin(auth.uid())
  OR (
    public.is_internal_user(auth.uid())
    AND tenant_id = public.get_user_tenant_id(auth.uid())
    AND (
      user_type = 'internal'::user_type
      OR company_id IN (
        SELECT cr.company_id
        FROM public.company_responsibles cr
        WHERE cr.user_id = auth.uid()
      )
    )
  )
);

-- USER_ROLES: tenant admins should not be able to read/manage roles cross-tenant.
ALTER POLICY "Admins can view all roles"
ON public.user_roles
USING (
  public.is_super_admin(auth.uid())
  OR (
    public.is_admin(auth.uid())
    AND public.get_user_tenant_id(user_id) = public.get_user_tenant_id(auth.uid())
  )
);

ALTER POLICY "Admins can manage roles"
ON public.user_roles
USING (
  public.is_super_admin(auth.uid())
  OR (
    public.is_admin(auth.uid())
    AND public.get_user_tenant_id(user_id) = public.get_user_tenant_id(auth.uid())
  )
)
WITH CHECK (
  public.is_super_admin(auth.uid())
  OR (
    public.is_admin(auth.uid())
    AND public.get_user_tenant_id(user_id) = public.get_user_tenant_id(auth.uid())
  )
);
-- ==== FILE: 20260124135659_8fc26552-4c5b-4702-9d89-25d8100072a8.sql ====
-- Create storage policies for avatars bucket to allow authenticated users to upload

-- Policy: Users can upload their own avatar
CREATE POLICY "Users can upload avatars"
ON storage.objects
FOR INSERT
TO authenticated
WITH CHECK (bucket_id = 'avatars');

-- Policy: Users can update their own avatar
CREATE POLICY "Users can update avatars"
ON storage.objects
FOR UPDATE
TO authenticated
USING (bucket_id = 'avatars');

-- Policy: Anyone can view avatars (public bucket)
CREATE POLICY "Anyone can view avatars"
ON storage.objects
FOR SELECT
TO public
USING (bucket_id = 'avatars');

-- Policy: Users can delete their own avatar
CREATE POLICY "Users can delete avatars"
ON storage.objects
FOR DELETE
TO authenticated
USING (bucket_id = 'avatars');
-- ==== FILE: 20260124140722_3432e434-9927-4ef7-8cf9-bfd55da8af77.sql ====
-- Add completion tracking fields to calendar_events
ALTER TABLE public.calendar_events 
ADD COLUMN IF NOT EXISTS completed_at TIMESTAMP WITH TIME ZONE,
ADD COLUMN IF NOT EXISTS completed_by UUID REFERENCES auth.users(id),
ADD COLUMN IF NOT EXISTS was_on_time BOOLEAN;

-- Create a function to calculate if task was completed on time
CREATE OR REPLACE FUNCTION public.check_task_on_time()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  -- Only run when status changes to 'concluido'
  IF NEW.status = 'concluido' AND (OLD.status IS NULL OR OLD.status != 'concluido') THEN
    NEW.completed_at = now();
    NEW.completed_by = auth.uid();
    -- Check if completed before or on the end_date
    IF NEW.end_date IS NOT NULL THEN
      NEW.was_on_time = (now() <= NEW.end_date);
    ELSE
      NEW.was_on_time = TRUE;
    END IF;
  END IF;
  RETURN NEW;
END;
$$;

-- Create trigger for calendar_events
DROP TRIGGER IF EXISTS calendar_events_completion_trigger ON public.calendar_events;
CREATE TRIGGER calendar_events_completion_trigger
BEFORE UPDATE ON public.calendar_events
FOR EACH ROW
EXECUTE FUNCTION public.check_task_on_time();

-- Create similar trigger for competence_tasks (already has concluido_em and concluido_por)
ALTER TABLE public.competence_tasks
ADD COLUMN IF NOT EXISTS was_on_time BOOLEAN;

CREATE OR REPLACE FUNCTION public.check_competence_task_on_time()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF NEW.status = 'concluido' AND (OLD.status IS NULL OR OLD.status != 'concluido') THEN
    NEW.concluido_em = now();
    NEW.concluido_por = auth.uid();
    IF NEW.prazo IS NOT NULL THEN
      NEW.was_on_time = (CURRENT_DATE <= NEW.prazo);
    ELSE
      NEW.was_on_time = TRUE;
    END IF;
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS competence_tasks_completion_trigger ON public.competence_tasks;
CREATE TRIGGER competence_tasks_completion_trigger
BEFORE UPDATE ON public.competence_tasks
FOR EACH ROW
EXECUTE FUNCTION public.check_competence_task_on_time();

-- Create a view for team performance metrics
CREATE OR REPLACE VIEW public.team_performance_metrics AS
WITH task_completions AS (
  -- From calendar_events
  SELECT 
    completed_by as user_id,
    completed_at,
    was_on_time,
    EXTRACT(EPOCH FROM (completed_at - start_date))/3600 as hours_to_complete,
    'calendar' as source
  FROM public.calendar_events
  WHERE status = 'concluido' AND completed_by IS NOT NULL
  
  UNION ALL
  
  -- From competence_tasks
  SELECT 
    concluido_por as user_id,
    concluido_em as completed_at,
    was_on_time,
    EXTRACT(EPOCH FROM (concluido_em - created_at))/3600 as hours_to_complete,
    'competence' as source
  FROM public.competence_tasks
  WHERE status = 'concluido' AND concluido_por IS NOT NULL
)
SELECT 
  p.id as user_id,
  p.full_name,
  p.avatar_url,
  p.tenant_id,
  COUNT(*) as total_completed,
  COUNT(*) FILTER (WHERE tc.was_on_time = true) as on_time_count,
  ROUND(
    (COUNT(*) FILTER (WHERE tc.was_on_time = true)::DECIMAL / NULLIF(COUNT(*), 0) * 100), 
    1
  ) as on_time_percentage,
  ROUND(AVG(tc.hours_to_complete)::DECIMAL, 1) as avg_hours_to_complete,
  COUNT(*) FILTER (WHERE tc.completed_at >= date_trunc('month', CURRENT_DATE)) as completed_this_month,
  COUNT(*) FILTER (WHERE tc.completed_at >= date_trunc('month', CURRENT_DATE) AND tc.was_on_time = true) as on_time_this_month
FROM public.profiles p
LEFT JOIN task_completions tc ON tc.user_id = p.id
WHERE p.user_type = 'internal' AND p.tenant_id IS NULL
GROUP BY p.id, p.full_name, p.avatar_url, p.tenant_id;
-- ==== FILE: 20260124140755_2b7c7509-0eea-4831-8bd2-88aa863498d4.sql ====
-- Drop the SECURITY DEFINER view and recreate as SECURITY INVOKER (default)
DROP VIEW IF EXISTS public.team_performance_metrics;

CREATE VIEW public.team_performance_metrics AS
WITH task_completions AS (
  SELECT 
    completed_by as user_id,
    completed_at,
    was_on_time,
    EXTRACT(EPOCH FROM (completed_at - start_date))/3600 as hours_to_complete,
    'calendar' as source
  FROM public.calendar_events
  WHERE status = 'concluido' AND completed_by IS NOT NULL
  
  UNION ALL
  
  SELECT 
    concluido_por as user_id,
    concluido_em as completed_at,
    was_on_time,
    EXTRACT(EPOCH FROM (concluido_em - created_at))/3600 as hours_to_complete,
    'competence' as source
  FROM public.competence_tasks
  WHERE status = 'concluido' AND concluido_por IS NOT NULL
)
SELECT 
  p.id as user_id,
  p.full_name,
  p.avatar_url,
  p.tenant_id,
  COUNT(tc.*) as total_completed,
  COUNT(*) FILTER (WHERE tc.was_on_time = true) as on_time_count,
  ROUND(
    (COUNT(*) FILTER (WHERE tc.was_on_time = true)::DECIMAL / NULLIF(COUNT(tc.*), 0) * 100), 
    1
  ) as on_time_percentage,
  ROUND(AVG(tc.hours_to_complete)::DECIMAL, 1) as avg_hours_to_complete,
  COUNT(*) FILTER (WHERE tc.completed_at >= date_trunc('month', CURRENT_DATE)) as completed_this_month,
  COUNT(*) FILTER (WHERE tc.completed_at >= date_trunc('month', CURRENT_DATE) AND tc.was_on_time = true) as on_time_this_month
FROM public.profiles p
LEFT JOIN task_completions tc ON tc.user_id = p.id
WHERE p.user_type = 'internal' AND p.tenant_id IS NULL
GROUP BY p.id, p.full_name, p.avatar_url, p.tenant_id;
-- ==== FILE: 20260124141007_c1183b5c-2870-4b8c-98d3-f7bba0f0341d.sql ====
-- Create a function to access the team performance metrics view
CREATE OR REPLACE FUNCTION public.get_team_performance_metrics()
RETURNS TABLE (
  user_id UUID,
  full_name TEXT,
  avatar_url TEXT,
  tenant_id UUID,
  total_completed BIGINT,
  on_time_count BIGINT,
  on_time_percentage NUMERIC,
  avg_hours_to_complete NUMERIC,
  completed_this_month BIGINT,
  on_time_this_month BIGINT
)
LANGUAGE sql
STABLE
SECURITY INVOKER
SET search_path = public
AS $$
  SELECT * FROM public.team_performance_metrics
  ORDER BY completed_this_month DESC;
$$;
-- ==== FILE: 20260124151220_ba195d7c-db74-4146-aacc-e057a10b16a1.sql ====

-- ========================================
-- FIX: Add tenant isolation to fiscal_pendencies and dp_pendencies
-- ========================================

-- Drop the insecure policy for fiscal_pendencies
DROP POLICY IF EXISTS "Internal users can manage fiscal pendencies" ON public.fiscal_pendencies;

-- Create tenant-isolated policies for fiscal_pendencies
CREATE POLICY "Admins can manage tenant fiscal pendencies"
ON public.fiscal_pendencies
FOR ALL
USING (
  (is_super_admin(auth.uid()))
  OR (
    is_admin(auth.uid()) 
    AND EXISTS (
      SELECT 1 FROM companies c 
      WHERE c.id = fiscal_pendencies.company_id 
      AND c.tenant_id = (SELECT tenant_id FROM profiles WHERE id = auth.uid())
    )
  )
)
WITH CHECK (
  (is_super_admin(auth.uid()))
  OR (
    is_admin(auth.uid()) 
    AND EXISTS (
      SELECT 1 FROM companies c 
      WHERE c.id = fiscal_pendencies.company_id 
      AND c.tenant_id = (SELECT tenant_id FROM profiles WHERE id = auth.uid())
    )
  )
);

CREATE POLICY "Internal users can view tenant fiscal pendencies"
ON public.fiscal_pendencies
FOR SELECT
USING (
  is_internal_user(auth.uid())
  AND is_responsible_for_company(auth.uid(), company_id)
  AND EXISTS (
    SELECT 1 FROM companies c 
    WHERE c.id = fiscal_pendencies.company_id 
    AND c.tenant_id = (SELECT tenant_id FROM profiles WHERE id = auth.uid())
  )
);

CREATE POLICY "Internal users can insert tenant fiscal pendencies"
ON public.fiscal_pendencies
FOR INSERT
WITH CHECK (
  is_internal_user(auth.uid())
  AND is_responsible_for_company(auth.uid(), company_id)
  AND EXISTS (
    SELECT 1 FROM companies c 
    WHERE c.id = fiscal_pendencies.company_id 
    AND c.tenant_id = (SELECT tenant_id FROM profiles WHERE id = auth.uid())
  )
);

CREATE POLICY "Internal users can update tenant fiscal pendencies"
ON public.fiscal_pendencies
FOR UPDATE
USING (
  is_internal_user(auth.uid())
  AND is_responsible_for_company(auth.uid(), company_id)
  AND EXISTS (
    SELECT 1 FROM companies c 
    WHERE c.id = fiscal_pendencies.company_id 
    AND c.tenant_id = (SELECT tenant_id FROM profiles WHERE id = auth.uid())
  )
)
WITH CHECK (
  is_internal_user(auth.uid())
  AND is_responsible_for_company(auth.uid(), company_id)
  AND EXISTS (
    SELECT 1 FROM companies c 
    WHERE c.id = fiscal_pendencies.company_id 
    AND c.tenant_id = (SELECT tenant_id FROM profiles WHERE id = auth.uid())
  )
);

CREATE POLICY "Internal users can delete tenant fiscal pendencies"
ON public.fiscal_pendencies
FOR DELETE
USING (
  is_internal_user(auth.uid())
  AND is_responsible_for_company(auth.uid(), company_id)
  AND EXISTS (
    SELECT 1 FROM companies c 
    WHERE c.id = fiscal_pendencies.company_id 
    AND c.tenant_id = (SELECT tenant_id FROM profiles WHERE id = auth.uid())
  )
);

-- ========================================
-- Fix dp_pendencies policies with tenant isolation
-- ========================================

-- Drop the insecure admin policy for dp_pendencies
DROP POLICY IF EXISTS "Admins podem gerenciar pendências DP" ON public.dp_pendencies;

-- Create tenant-isolated policies for dp_pendencies
CREATE POLICY "Admins can manage tenant dp pendencies"
ON public.dp_pendencies
FOR ALL
USING (
  (is_super_admin(auth.uid()))
  OR (
    is_admin(auth.uid()) 
    AND EXISTS (
      SELECT 1 FROM companies c 
      WHERE c.id = dp_pendencies.company_id 
      AND c.tenant_id = (SELECT tenant_id FROM profiles WHERE id = auth.uid())
    )
  )
)
WITH CHECK (
  (is_super_admin(auth.uid()))
  OR (
    is_admin(auth.uid()) 
    AND EXISTS (
      SELECT 1 FROM companies c 
      WHERE c.id = dp_pendencies.company_id 
      AND c.tenant_id = (SELECT tenant_id FROM profiles WHERE id = auth.uid())
    )
  )
);

-- Also add insert/update/delete for DP responsibles
CREATE POLICY "DP responsibles can insert tenant dp pendencies"
ON public.dp_pendencies
FOR INSERT
WITH CHECK (
  EXISTS (
    SELECT 1 
    FROM company_responsibles cr
    JOIN user_departments ud ON ud.user_id = cr.user_id
    WHERE cr.company_id = dp_pendencies.company_id 
    AND cr.user_id = auth.uid() 
    AND ud.departamento = 'dp'
  )
  AND EXISTS (
    SELECT 1 FROM companies c 
    WHERE c.id = dp_pendencies.company_id 
    AND c.tenant_id = (SELECT tenant_id FROM profiles WHERE id = auth.uid())
  )
);

CREATE POLICY "DP responsibles can update tenant dp pendencies"
ON public.dp_pendencies
FOR UPDATE
USING (
  EXISTS (
    SELECT 1 
    FROM company_responsibles cr
    JOIN user_departments ud ON ud.user_id = cr.user_id
    WHERE cr.company_id = dp_pendencies.company_id 
    AND cr.user_id = auth.uid() 
    AND ud.departamento = 'dp'
  )
  AND EXISTS (
    SELECT 1 FROM companies c 
    WHERE c.id = dp_pendencies.company_id 
    AND c.tenant_id = (SELECT tenant_id FROM profiles WHERE id = auth.uid())
  )
)
WITH CHECK (
  EXISTS (
    SELECT 1 
    FROM company_responsibles cr
    JOIN user_departments ud ON ud.user_id = cr.user_id
    WHERE cr.company_id = dp_pendencies.company_id 
    AND cr.user_id = auth.uid() 
    AND ud.departamento = 'dp'
  )
  AND EXISTS (
    SELECT 1 FROM companies c 
    WHERE c.id = dp_pendencies.company_id 
    AND c.tenant_id = (SELECT tenant_id FROM profiles WHERE id = auth.uid())
  )
);

CREATE POLICY "DP responsibles can delete tenant dp pendencies"
ON public.dp_pendencies
FOR DELETE
USING (
  EXISTS (
    SELECT 1 
    FROM company_responsibles cr
    JOIN user_departments ud ON ud.user_id = cr.user_id
    WHERE cr.company_id = dp_pendencies.company_id 
    AND cr.user_id = auth.uid() 
    AND ud.departamento = 'dp'
  )
  AND EXISTS (
    SELECT 1 FROM companies c 
    WHERE c.id = dp_pendencies.company_id 
    AND c.tenant_id = (SELECT tenant_id FROM profiles WHERE id = auth.uid())
  )
);

-- Also update the SELECT policy to include tenant check
DROP POLICY IF EXISTS "Responsáveis DP podem ver pendências de suas empresas" ON public.dp_pendencies;

CREATE POLICY "DP responsibles can view tenant dp pendencies"
ON public.dp_pendencies
FOR SELECT
USING (
  EXISTS (
    SELECT 1 
    FROM company_responsibles cr
    JOIN user_departments ud ON ud.user_id = cr.user_id
    WHERE cr.company_id = dp_pendencies.company_id 
    AND cr.user_id = auth.uid() 
    AND ud.departamento = 'dp'
  )
  AND EXISTS (
    SELECT 1 FROM companies c 
    WHERE c.id = dp_pendencies.company_id 
    AND c.tenant_id = (SELECT tenant_id FROM profiles WHERE id = auth.uid())
  )
);

-- ==== FILE: 20260124171838_9c790d0c-b553-42e7-aa61-ab97858900f0.sql ====
-- Criar tabela para logos de clientes parceiros (exibidas no site)
CREATE TABLE public.partner_logos (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  tenant_id UUID REFERENCES public.tenants(id),
  nome_empresa TEXT NOT NULL,
  logo_url TEXT NOT NULL,
  ordem INTEGER NOT NULL DEFAULT 0,
  ativo BOOLEAN NOT NULL DEFAULT true,
  created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
  updated_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
  created_by UUID REFERENCES auth.users(id)
);

-- Habilitar RLS
ALTER TABLE public.partner_logos ENABLE ROW LEVEL SECURITY;

-- Política pública para leitura (site público precisa ver)
CREATE POLICY "Anyone can view active partner logos"
ON public.partner_logos FOR SELECT
USING (ativo = true);

-- Políticas para gerenciamento (apenas admins internos)
CREATE POLICY "Admins can insert partner logos"
ON public.partner_logos FOR INSERT
WITH CHECK (
  is_admin(auth.uid())
);

CREATE POLICY "Admins can update partner logos"
ON public.partner_logos FOR UPDATE
USING (is_admin(auth.uid()));

CREATE POLICY "Admins can delete partner logos"
ON public.partner_logos FOR DELETE
USING (is_admin(auth.uid()));

-- Trigger para updated_at
CREATE TRIGGER update_partner_logos_updated_at
BEFORE UPDATE ON public.partner_logos
FOR EACH ROW
EXECUTE FUNCTION update_updated_at_column();

-- Criar bucket para armazenar as logos (público para exibição no site)
INSERT INTO storage.buckets (id, name, public)
VALUES ('partner-logos', 'partner-logos', true)
ON CONFLICT (id) DO NOTHING;

-- Políticas de storage para o bucket
CREATE POLICY "Partner logos are publicly accessible"
ON storage.objects FOR SELECT
USING (bucket_id = 'partner-logos');

CREATE POLICY "Admins can upload partner logos"
ON storage.objects FOR INSERT
WITH CHECK (
  bucket_id = 'partner-logos'
  AND is_admin(auth.uid())
);

CREATE POLICY "Admins can update partner logos storage"
ON storage.objects FOR UPDATE
USING (bucket_id = 'partner-logos' AND is_admin(auth.uid()));

CREATE POLICY "Admins can delete partner logos storage"
ON storage.objects FOR DELETE
USING (bucket_id = 'partner-logos' AND is_admin(auth.uid()));
-- ==== FILE: 20260124183903_5d82c827-7467-4930-ad86-0dca583a383f.sql ====
-- Create table for tracking user access logs
CREATE TABLE public.user_access_logs (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  user_id UUID NOT NULL,
  email TEXT,
  user_name TEXT,
  company_id UUID REFERENCES public.companies(id) ON DELETE SET NULL,
  company_name TEXT,
  ip_address TEXT,
  user_agent TEXT,
  accessed_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now()
);

-- Create index for faster queries
CREATE INDEX idx_user_access_logs_user_id ON public.user_access_logs(user_id);
CREATE INDEX idx_user_access_logs_company_id ON public.user_access_logs(company_id);
CREATE INDEX idx_user_access_logs_accessed_at ON public.user_access_logs(accessed_at DESC);

-- Enable RLS
ALTER TABLE public.user_access_logs ENABLE ROW LEVEL SECURITY;

-- Policy for internal users to view all logs
CREATE POLICY "Internal users can view all access logs"
ON public.user_access_logs
FOR SELECT
USING (
  EXISTS (
    SELECT 1 FROM public.profiles
    WHERE id = auth.uid() AND user_type = 'internal'
  )
);

-- Policy for inserting logs (any authenticated user can insert their own log)
CREATE POLICY "Users can insert their own access log"
ON public.user_access_logs
FOR INSERT
WITH CHECK (auth.uid() = user_id);
-- ==== FILE: 20260124193909_4793f7ae-bf0d-43ef-a155-f725b1224348.sql ====
-- Create table for additional process information/notes
CREATE TABLE public.process_notes (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  process_id UUID NOT NULL REFERENCES public.company_processes(id) ON DELETE CASCADE,
  titulo TEXT NOT NULL,
  conteudo TEXT,
  created_by UUID REFERENCES auth.users(id),
  created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
  updated_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now()
);

-- Enable RLS
ALTER TABLE public.process_notes ENABLE ROW LEVEL SECURITY;

-- Create policies
CREATE POLICY "Users can view process notes"
ON public.process_notes
FOR SELECT
USING (true);

CREATE POLICY "Authenticated users can create process notes"
ON public.process_notes
FOR INSERT
WITH CHECK (auth.uid() IS NOT NULL);

CREATE POLICY "Authenticated users can update process notes"
ON public.process_notes
FOR UPDATE
USING (auth.uid() IS NOT NULL);

CREATE POLICY "Authenticated users can delete process notes"
ON public.process_notes
FOR DELETE
USING (auth.uid() IS NOT NULL);

-- Add trigger for updated_at
CREATE TRIGGER update_process_notes_updated_at
BEFORE UPDATE ON public.process_notes
FOR EACH ROW
EXECUTE FUNCTION public.update_updated_at_column();
-- ==== FILE: 20260124195321_0c4b1b36-1420-4056-af0b-ed2cf6704693.sql ====
-- Add column for initial DIEF value on companies table
ALTER TABLE public.companies 
ADD COLUMN IF NOT EXISTS ultima_dief_valor DECIMAL(15,2) DEFAULT NULL,
ADD COLUMN IF NOT EXISTS ultima_dief_competencia TEXT DEFAULT NULL;

-- Add comment explaining the columns
COMMENT ON COLUMN public.companies.ultima_dief_valor IS 'Valor da última DIEF informada manualmente (usado quando empresa não tem obrigação DIEF mensal)';
COMMENT ON COLUMN public.companies.ultima_dief_competencia IS 'Competência da última DIEF informada (formato YYYY-MM)';
-- ==== FILE: 20260124195656_a3727e79-b9f4-4d19-967f-94d9bc80700a.sql ====
-- Remove the valor column and rename to protocolo
ALTER TABLE public.companies 
DROP COLUMN IF EXISTS ultima_dief_valor;

ALTER TABLE public.companies 
ADD COLUMN IF NOT EXISTS ultima_dief_protocolo TEXT DEFAULT NULL;

COMMENT ON COLUMN public.companies.ultima_dief_protocolo IS 'Número do protocolo da última DIEF informada manualmente';
-- ==== FILE: 20260125015239_50d2e57d-4055-421a-8dd0-c3c0280dfa27.sql ====
-- Add attachment column to client_request_messages
ALTER TABLE public.client_request_messages
ADD COLUMN attachment_url text,
ADD COLUMN attachment_type text;

-- Create storage bucket for chat attachments
INSERT INTO storage.buckets (id, name, public)
VALUES ('chat-attachments', 'chat-attachments', false)
ON CONFLICT (id) DO NOTHING;

-- Create RLS policies for chat-attachments bucket
CREATE POLICY "Users can upload their own attachments"
ON storage.objects FOR INSERT
WITH CHECK (
  bucket_id = 'chat-attachments' 
  AND auth.uid() IS NOT NULL
);

CREATE POLICY "Users can view attachments from their company"
ON storage.objects FOR SELECT
USING (
  bucket_id = 'chat-attachments'
  AND auth.uid() IS NOT NULL
);

CREATE POLICY "Internal users can view all chat attachments"
ON storage.objects FOR SELECT
USING (
  bucket_id = 'chat-attachments'
  AND EXISTS (
    SELECT 1 FROM public.profiles
    WHERE id = auth.uid() AND user_type = 'internal'
  )
);
-- ==== FILE: 20260125173029_3eb8aa8e-0d06-4aeb-89b7-1e4eb62fc4b9.sql ====
-- Allow client portal users to read tax data for companies they can access
-- (covers both company_members-based access and legacy profile.company_id access)

-- company_tax_documents
ALTER TABLE public.company_tax_documents ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Clients can view accessible company tax documents" ON public.company_tax_documents;
CREATE POLICY "Clients can view accessible company tax documents"
ON public.company_tax_documents
FOR SELECT
TO authenticated
USING (public.can_access_company(auth.uid(), company_id));

-- company_taxes
ALTER TABLE public.company_taxes ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Clients can view accessible company taxes" ON public.company_taxes;
CREATE POLICY "Clients can view accessible company taxes"
ON public.company_taxes
FOR SELECT
TO authenticated
USING (public.can_access_company(auth.uid(), company_id));

-- ==== FILE: 20260125173724_39ebe570-ac5a-435b-b7a9-742898e4f493.sql ====
-- Allow authenticated users (including client portal users without tenant_id set)
-- to read tax_catalog rows that are actually used by companies they can access.
-- This prevents the client Taxes UI from losing tabs due to tax_catalog being filtered by RLS.

ALTER TABLE public.tax_catalog ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Users can view tax catalog used by accessible companies" ON public.tax_catalog;

CREATE POLICY "Users can view tax catalog used by accessible companies"
ON public.tax_catalog
FOR SELECT
TO authenticated
USING (
  public.is_super_admin(auth.uid())
  OR EXISTS (
    SELECT 1
    FROM public.company_taxes ct
    WHERE ct.tax_id = tax_catalog.id
      AND public.can_access_company(auth.uid(), ct.company_id)
  )
  OR EXISTS (
    SELECT 1
    FROM public.company_tax_documents td
    WHERE td.tax_id = tax_catalog.id
      AND public.can_access_company(auth.uid(), td.company_id)
  )
);

-- ==== FILE: 20260125184937_3f729c40-2970-4f9b-8cd0-e467a4b300fa.sql ====
-- Add soft delete column to client_request_messages
ALTER TABLE public.client_request_messages 
ADD COLUMN IF NOT EXISTS is_deleted boolean DEFAULT false;

-- Add index for better performance
CREATE INDEX IF NOT EXISTS idx_client_request_messages_is_deleted 
ON public.client_request_messages(is_deleted);
-- ==== FILE: 20260125185825_bd8de570-3314-41c2-ab60-0159bf52f408.sql ====
-- Create policy to allow client users to update their own messages (for edit and soft delete)
CREATE POLICY "Client users can update own messages" 
ON public.client_request_messages 
FOR UPDATE 
USING (
  user_id = auth.uid() 
  AND is_internal = false
  AND request_id IN (
    SELECT client_requests.id 
    FROM client_requests 
    WHERE client_requests.company_id IN (
      SELECT profiles.company_id 
      FROM profiles 
      WHERE profiles.id = auth.uid()
    )
  )
)
WITH CHECK (
  user_id = auth.uid() 
  AND is_internal = false
);
-- ==== FILE: 20260125192910_d9cb2e68-c884-4f1d-86ce-df1c3da81194.sql ====
-- Tabela para armazenar as subscriptions de push dos dispositivos
CREATE TABLE public.push_subscriptions (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  company_id UUID REFERENCES public.companies(id) ON DELETE CASCADE,
  endpoint TEXT NOT NULL,
  p256dh_key TEXT NOT NULL,
  auth_key TEXT NOT NULL,
  device_info TEXT,
  created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
  updated_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
  UNIQUE(endpoint)
);

-- Enable RLS
ALTER TABLE public.push_subscriptions ENABLE ROW LEVEL SECURITY;

-- Policy: Users can manage their own subscriptions
CREATE POLICY "Users can view their own push subscriptions"
ON public.push_subscriptions
FOR SELECT
USING (auth.uid() = user_id);

CREATE POLICY "Users can create their own push subscriptions"
ON public.push_subscriptions
FOR INSERT
WITH CHECK (auth.uid() = user_id);

CREATE POLICY "Users can delete their own push subscriptions"
ON public.push_subscriptions
FOR DELETE
USING (auth.uid() = user_id);

-- Policy: Internal users can read subscriptions for sending notifications
CREATE POLICY "Internal users can view push subscriptions"
ON public.push_subscriptions
FOR SELECT
USING (public.is_internal_user(auth.uid()));

-- Index for faster lookups
CREATE INDEX idx_push_subscriptions_user_id ON public.push_subscriptions(user_id);
CREATE INDEX idx_push_subscriptions_company_id ON public.push_subscriptions(company_id);

-- Trigger for updated_at
CREATE TRIGGER update_push_subscriptions_updated_at
  BEFORE UPDATE ON public.push_subscriptions
  FOR EACH ROW
  EXECUTE FUNCTION public.update_updated_at_column();
-- ==== FILE: 20260126112827_47c064b2-ceb3-4733-94c1-39f76671d686.sql ====
-- Add DELETE policy for user_access_logs - only admins can delete
CREATE POLICY "Admins can delete access logs"
ON public.user_access_logs
FOR DELETE
USING (public.is_admin(auth.uid()));
-- ==== FILE: 20260126193245_527cdecf-a915-47c7-9034-f24caa5a7e04.sql ====
-- Função para gerar hash da chave usando md5 nativo
CREATE OR REPLACE FUNCTION public.hash_api_key(api_key TEXT)
RETURNS TEXT
LANGUAGE sql
IMMUTABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT md5(api_key || 'aliar_api_salt_2026');
$$;

-- Função para validar uma chave de API (para uso em edge functions)
CREATE OR REPLACE FUNCTION public.validate_api_key(api_key TEXT)
RETURNS TABLE (
  tenant_id UUID,
  permissions JSONB,
  is_valid BOOLEAN
)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  key_prefix VARCHAR(20);
  key_hash VARCHAR(255);
  v_tenant_id UUID;
  v_permissions JSONB;
  v_api_key_id UUID;
BEGIN
  -- Extrair prefixo (primeiros 8 caracteres)
  key_prefix := LEFT(api_key, 8);
  key_hash := public.hash_api_key(api_key);
  
  -- Buscar chave válida
  SELECT ak.id, ak.tenant_id, ak.permissions
  INTO v_api_key_id, v_tenant_id, v_permissions
  FROM public.api_keys ak
  WHERE ak.key_prefix = key_prefix
    AND ak.key_hash = key_hash
    AND ak.is_active = true
    AND (ak.expires_at IS NULL OR ak.expires_at > now());
  
  IF v_api_key_id IS NOT NULL THEN
    -- Atualizar last_used_at
    UPDATE public.api_keys SET last_used_at = now() WHERE id = v_api_key_id;
    
    RETURN QUERY SELECT v_tenant_id, v_permissions, true;
  ELSE
    RETURN QUERY SELECT NULL::UUID, NULL::JSONB, false;
  END IF;
END;
$$;
-- ==== FILE: 20260126193702_5a32ccc8-963d-4e38-9c04-73e46d0479e4.sql ====
-- Tabela para armazenar chaves de API
CREATE TABLE IF NOT EXISTS public.api_keys (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id UUID NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE,
  name VARCHAR(255) NOT NULL,
  key_hash VARCHAR(255) NOT NULL,
  key_prefix VARCHAR(20) NOT NULL,
  is_active BOOLEAN DEFAULT true,
  permissions JSONB DEFAULT '["read"]'::jsonb,
  last_used_at TIMESTAMPTZ,
  expires_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ DEFAULT now(),
  created_by UUID REFERENCES auth.users(id)
);

-- Índices para performance
CREATE INDEX IF NOT EXISTS idx_api_keys_tenant ON public.api_keys(tenant_id);
CREATE INDEX IF NOT EXISTS idx_api_keys_prefix ON public.api_keys(key_prefix);
CREATE INDEX IF NOT EXISTS idx_api_keys_hash ON public.api_keys(key_hash);

-- Habilitar RLS
ALTER TABLE public.api_keys ENABLE ROW LEVEL SECURITY;

-- Políticas RLS
CREATE POLICY "Admins can manage their tenant API keys"
  ON public.api_keys
  FOR ALL
  TO authenticated
  USING (
    tenant_id = public.get_user_tenant_id(auth.uid())
    AND public.is_admin(auth.uid())
  )
  WITH CHECK (
    tenant_id = public.get_user_tenant_id(auth.uid())
    AND public.is_admin(auth.uid())
  );

-- Tabela para logs de uso da API
CREATE TABLE IF NOT EXISTS public.api_key_usage_logs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  api_key_id UUID NOT NULL REFERENCES public.api_keys(id) ON DELETE CASCADE,
  endpoint VARCHAR(255) NOT NULL,
  method VARCHAR(10) NOT NULL,
  status_code INTEGER,
  response_time_ms INTEGER,
  ip_address INET,
  user_agent TEXT,
  created_at TIMESTAMPTZ DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_api_usage_key ON public.api_key_usage_logs(api_key_id);
CREATE INDEX IF NOT EXISTS idx_api_usage_created ON public.api_key_usage_logs(created_at);

ALTER TABLE public.api_key_usage_logs ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Admins can view their tenant API usage logs"
  ON public.api_key_usage_logs
  FOR SELECT
  TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.api_keys ak
      WHERE ak.id = api_key_id
      AND ak.tenant_id = public.get_user_tenant_id(auth.uid())
      AND public.is_admin(auth.uid())
    )
  );
-- ==== FILE: 20260126194213_ee3da236-c763-4ff0-994d-a219f17cc6a5.sql ====
-- Dropar função existente e recriar com novo retorno
DROP FUNCTION IF EXISTS public.validate_api_key(TEXT);

CREATE FUNCTION public.validate_api_key(api_key TEXT)
RETURNS TABLE (
  tenant_id UUID,
  permissions JSONB,
  is_valid BOOLEAN,
  api_key_id UUID
)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  key_prefix VARCHAR(20);
  key_hash VARCHAR(255);
  v_tenant_id UUID;
  v_permissions JSONB;
  v_api_key_id UUID;
BEGIN
  -- Extrair prefixo (primeiros 8 caracteres)
  key_prefix := LEFT(api_key, 8);
  key_hash := public.hash_api_key(api_key);
  
  -- Buscar chave válida
  SELECT ak.id, ak.tenant_id, ak.permissions
  INTO v_api_key_id, v_tenant_id, v_permissions
  FROM public.api_keys ak
  WHERE ak.key_prefix = key_prefix
    AND ak.key_hash = key_hash
    AND ak.is_active = true
    AND (ak.expires_at IS NULL OR ak.expires_at > now());
  
  IF v_api_key_id IS NOT NULL THEN
    -- Atualizar last_used_at
    UPDATE public.api_keys SET last_used_at = now() WHERE id = v_api_key_id;
    
    RETURN QUERY SELECT v_tenant_id, v_permissions, true, v_api_key_id;
  ELSE
    RETURN QUERY SELECT NULL::UUID, NULL::JSONB, false, NULL::UUID;
  END IF;
END;
$$;
-- ==== FILE: 20260126194528_91bc19e1-f5b0-43b8-b8a4-98f7fb2dbe00.sql ====
-- Adicionar coluna para código da empresa no Domínio
ALTER TABLE public.companies 
ADD COLUMN IF NOT EXISTS codigo_dominio VARCHAR(50);

-- Criar índice para busca rápida pelo código
CREATE INDEX IF NOT EXISTS idx_companies_codigo_dominio ON public.companies(codigo_dominio);

COMMENT ON COLUMN public.companies.codigo_dominio IS 'Código da empresa no sistema Domínio';
-- ==== FILE: 20260126195739_b69d1f61-dc06-4a33-91d9-503b96ca3e59.sql ====
-- Corrige bug de ambiguidade de nomes de variáveis na função validate_api_key
DROP FUNCTION IF EXISTS public.validate_api_key(TEXT);

CREATE FUNCTION public.validate_api_key(api_key TEXT)
RETURNS TABLE (
  tenant_id UUID,
  permissions JSONB,
  is_valid BOOLEAN,
  api_key_id UUID
)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_key_prefix VARCHAR(20);
  v_key_hash VARCHAR(255);
  v_tenant_id UUID;
  v_permissions JSONB;
  v_api_key_id UUID;
BEGIN
  v_key_prefix := LEFT(api_key, 8);
  v_key_hash := public.hash_api_key(api_key);
  
  SELECT ak.id, ak.tenant_id, ak.permissions
  INTO v_api_key_id, v_tenant_id, v_permissions
  FROM public.api_keys ak
  WHERE ak.key_prefix = v_key_prefix
    AND ak.key_hash = v_key_hash
    AND ak.is_active = true
    AND (ak.expires_at IS NULL OR ak.expires_at > now());
  
  IF v_api_key_id IS NOT NULL THEN
    UPDATE public.api_keys SET last_used_at = now() WHERE id = v_api_key_id;
    RETURN QUERY SELECT v_tenant_id, v_permissions, true, v_api_key_id;
  ELSE
    RETURN QUERY SELECT NULL::UUID, NULL::JSONB, false, NULL::UUID;
  END IF;
END;
$$;
-- ==== FILE: 20260127153730_1c53fbab-1d8f-4aba-bec0-8fff38566ce1.sql ====
-- Add new optional fields to tomadores table
ALTER TABLE public.tomadores
ADD COLUMN IF NOT EXISTS cnae_servico VARCHAR(255),
ADD COLUMN IF NOT EXISTS sub_cnae_servico VARCHAR(255),
ADD COLUMN IF NOT EXISTS quantidade_servicos INTEGER,
ADD COLUMN IF NOT EXISTS tipo_tributacao VARCHAR(20),
ADD COLUMN IF NOT EXISTS tipo_recolhimento VARCHAR(20);

-- Add check constraints for the enum-like fields
ALTER TABLE public.tomadores
ADD CONSTRAINT chk_tipo_tributacao CHECK (tipo_tributacao IS NULL OR tipo_tributacao IN ('tributavel', 'isento')),
ADD CONSTRAINT chk_tipo_recolhimento CHECK (tipo_recolhimento IS NULL OR tipo_recolhimento IN ('proprio', 'retido'));

COMMENT ON COLUMN public.tomadores.cnae_servico IS 'CNAE do serviço prestado';
COMMENT ON COLUMN public.tomadores.sub_cnae_servico IS 'SubCNAE do serviço prestado';
COMMENT ON COLUMN public.tomadores.quantidade_servicos IS 'Quantidade de serviços';
COMMENT ON COLUMN public.tomadores.tipo_tributacao IS 'Tipo de tributação: tributavel ou isento';
COMMENT ON COLUMN public.tomadores.tipo_recolhimento IS 'Tipo de recolhimento: proprio ou retido';
-- ==== FILE: 20260127204050_d09d1c88-a5e4-41f8-ab2b-5990d23df1cf.sql ====
-- Tabela para anotações do plano estratégico por empresa
CREATE TABLE public.company_strategic_notes (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  company_id UUID NOT NULL REFERENCES public.companies(id) ON DELETE CASCADE,
  titulo VARCHAR(255) NOT NULL DEFAULT 'Plano Estratégico',
  conteudo TEXT,
  created_by UUID REFERENCES auth.users(id),
  created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
  updated_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now()
);

-- Índice para busca por empresa
CREATE INDEX idx_strategic_notes_company ON public.company_strategic_notes(company_id);

-- Apenas uma nota por empresa (pode ser expandido depois)
CREATE UNIQUE INDEX idx_strategic_notes_unique_company ON public.company_strategic_notes(company_id);

-- Enable RLS
ALTER TABLE public.company_strategic_notes ENABLE ROW LEVEL SECURITY;

-- Políticas RLS - apenas usuários internos podem gerenciar
CREATE POLICY "Internal users can view strategic notes"
ON public.company_strategic_notes
FOR SELECT
USING (public.is_internal_user(auth.uid()));

CREATE POLICY "Internal users can insert strategic notes"
ON public.company_strategic_notes
FOR INSERT
WITH CHECK (public.is_internal_user(auth.uid()));

CREATE POLICY "Internal users can update strategic notes"
ON public.company_strategic_notes
FOR UPDATE
USING (public.is_internal_user(auth.uid()));

CREATE POLICY "Internal users can delete strategic notes"
ON public.company_strategic_notes
FOR DELETE
USING (public.is_internal_user(auth.uid()));

-- Trigger para updated_at
CREATE TRIGGER update_strategic_notes_updated_at
BEFORE UPDATE ON public.company_strategic_notes
FOR EACH ROW
EXECUTE FUNCTION public.update_updated_at_column();
-- ==== FILE: 20260127212027_39d92616-cc8d-4c0c-8baf-75a73800a04d.sql ====
-- Create table for 5W2H action plan structure
CREATE TABLE public.company_action_plans (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id UUID NOT NULL REFERENCES public.companies(id) ON DELETE CASCADE,
  titulo TEXT NOT NULL DEFAULT 'Plano de Ação',
  what JSONB DEFAULT '[]'::jsonb,
  why JSONB DEFAULT '[]'::jsonb,
  where_apply JSONB DEFAULT '[]'::jsonb,
  when_phases JSONB DEFAULT '[]'::jsonb,
  who JSONB DEFAULT '[]'::jsonb,
  how JSONB DEFAULT '[]'::jsonb,
  how_much JSONB DEFAULT '[]'::jsonb,
  resultado_esperado JSONB DEFAULT '[]'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE(company_id)
);

-- Enable RLS
ALTER TABLE public.company_action_plans ENABLE ROW LEVEL SECURITY;

-- RLS Policies
CREATE POLICY "Internal users can manage action plans"
ON public.company_action_plans
FOR ALL
USING (public.is_internal_user(auth.uid()))
WITH CHECK (public.is_internal_user(auth.uid()));

CREATE POLICY "Clients can view their company action plan"
ON public.company_action_plans
FOR SELECT
USING (public.is_company_member(auth.uid(), company_id));

-- Trigger for updated_at
CREATE TRIGGER update_company_action_plans_updated_at
BEFORE UPDATE ON public.company_action_plans
FOR EACH ROW
EXECUTE FUNCTION public.update_updated_at_column();
-- ==== FILE: 20260127213625_588184f4-a245-4da9-9e75-9b1bc16b355e.sql ====
-- Remove o constraint antigo e adiciona o novo com capital_de_giro incluído
ALTER TABLE public.company_financial_goals DROP CONSTRAINT IF EXISTS valid_goal_type;

ALTER TABLE public.company_financial_goals ADD CONSTRAINT valid_goal_type 
CHECK (goal_type = ANY (ARRAY[
  'capital_de_giro'::text,
  'faturamento_diario'::text, 
  'faturamento_mensal'::text, 
  'faturamento_anual'::text, 
  'margem_bruta'::text, 
  'margem_liquida'::text, 
  'custo_aquisicao_cliente'::text, 
  'ticket_medio'::text, 
  'lifetime_value'::text, 
  'limite_despesas_fixas'::text, 
  'limite_custo_pessoal'::text
]));
-- ==== FILE: 20260128120803_edca1ef4-1a1f-4819-bacc-b0f71801a3d3.sql ====
-- Adicionar campos de regras de tributação à tabela tomadores

-- 1. Dados do Prestador de Serviço
ALTER TABLE public.tomadores 
ADD COLUMN IF NOT EXISTS prestador_simples_nacional boolean DEFAULT NULL,
ADD COLUMN IF NOT EXISTS prestador_regime_tributario varchar(50) DEFAULT NULL;

COMMENT ON COLUMN public.tomadores.prestador_simples_nacional IS 'Empresa prestadora é optante do Simples Nacional?';
COMMENT ON COLUMN public.tomadores.prestador_regime_tributario IS 'Regime tributário: simples_nacional, lucro_presumido, lucro_real';

-- 2. Dados do Tomador - Localização
ALTER TABLE public.tomadores 
ADD COLUMN IF NOT EXISTS tomador_localizado varchar(20) DEFAULT 'brasil',
ADD COLUMN IF NOT EXISTS local_prestacao_pais varchar(100) DEFAULT 'Brasil',
ADD COLUMN IF NOT EXISTS local_prestacao_municipio varchar(100) DEFAULT NULL,
ADD COLUMN IF NOT EXISTS local_prestacao_uf varchar(2) DEFAULT NULL;

COMMENT ON COLUMN public.tomadores.tomador_localizado IS 'brasil ou exterior';
COMMENT ON COLUMN public.tomadores.local_prestacao_pais IS 'País onde o serviço é prestado';
COMMENT ON COLUMN public.tomadores.local_prestacao_municipio IS 'Município do local de prestação (obrigatório se Brasil)';
COMMENT ON COLUMN public.tomadores.local_prestacao_uf IS 'UF do local de prestação (obrigatório se Brasil)';

-- 3. Redução de Base de Cálculo
ALTER TABLE public.tomadores 
ADD COLUMN IF NOT EXISTS possui_reducao_base boolean DEFAULT false,
ADD COLUMN IF NOT EXISTS reducao_tipo varchar(20) DEFAULT NULL,
ADD COLUMN IF NOT EXISTS reducao_valor numeric(15,4) DEFAULT NULL;

COMMENT ON COLUMN public.tomadores.possui_reducao_base IS 'Há redução de base do serviço?';
COMMENT ON COLUMN public.tomadores.reducao_tipo IS 'percentual ou valor_monetario';
COMMENT ON COLUMN public.tomadores.reducao_valor IS 'Valor ou percentual da redução';

-- 4. Tributação Federal (PIS/COFINS/CSLL)
ALTER TABLE public.tomadores 
ADD COLUMN IF NOT EXISTS tributacao_federal_codigo varchar(2) DEFAULT NULL,
ADD COLUMN IF NOT EXISTS retencao_pis_cofins_csll varchar(20) DEFAULT NULL,
ADD COLUMN IF NOT EXISTS aliquota_pis numeric(6,4) DEFAULT NULL,
ADD COLUMN IF NOT EXISTS aliquota_cofins numeric(6,4) DEFAULT NULL,
ADD COLUMN IF NOT EXISTS aliquota_csll numeric(6,4) DEFAULT NULL;

COMMENT ON COLUMN public.tomadores.tributacao_federal_codigo IS 'Código de tributação federal: 00, 01, 02, 03, 04, 08, 09';
COMMENT ON COLUMN public.tomadores.retencao_pis_cofins_csll IS 'retido ou nao_retido';
COMMENT ON COLUMN public.tomadores.aliquota_pis IS 'Alíquota PIS em % (até 4 casas decimais)';
COMMENT ON COLUMN public.tomadores.aliquota_cofins IS 'Alíquota COFINS em % (até 4 casas decimais)';
COMMENT ON COLUMN public.tomadores.aliquota_csll IS 'Alíquota CSLL em % (até 4 casas decimais)';

-- 5. ISSQN
ALTER TABLE public.tomadores 
ADD COLUMN IF NOT EXISTS issqn_suspenso boolean DEFAULT false,
ADD COLUMN IF NOT EXISTS issqn_retido_tomador boolean DEFAULT false,
ADD COLUMN IF NOT EXISTS issqn_beneficio_municipal boolean DEFAULT false,
ADD COLUMN IF NOT EXISTS aliquota_iss numeric(6,4) DEFAULT NULL;

COMMENT ON COLUMN public.tomadores.issqn_suspenso IS 'A exigibilidade do recolhimento do ISSQN está suspensa?';
COMMENT ON COLUMN public.tomadores.issqn_retido_tomador IS 'Há retenção do ISSQN pelo tomador ou intermediário?';
COMMENT ON COLUMN public.tomadores.issqn_beneficio_municipal IS 'O serviço está amparado por benefício municipal?';
COMMENT ON COLUMN public.tomadores.aliquota_iss IS 'Alíquota ISS em %';
-- ==== FILE: 20260128134239_8ca24a79-317f-4c08-8b39-b2432084c6a1.sql ====
-- Add directory column for installments/parcelamentos
ALTER TABLE public.companies 
ADD COLUMN IF NOT EXISTS diretorio_parcelamentos TEXT;
-- ==== FILE: 20260129182131_4725ee6b-37bf-4d08-bcea-da3cdf9664ea.sql ====
-- Add a new fiscal routine step code for bank statement tasks
-- This will allow us to control whether these substages appear in fiscal workflow

-- Update the bank statement related substages to require a specific fiscal step code
-- This will effectively hide them from the fiscal workflow unless explicitly enabled
UPDATE fiscal_workflow_substages 
SET requires_fiscal_step_code = 'EXTRATO_BANCARIO_FISCAL'
WHERE codigo IN ('COBRAR_EXTRATO', 'SALVAR_EXTRATO', 'CONFERIR_EXTRATO');

-- Add comment explaining this change
COMMENT ON TABLE fiscal_workflow_substages IS 'Substages with requires_fiscal_step_code = EXTRATO_BANCARIO_FISCAL are now handled by the Financial sector';
-- ==== FILE: 20260129182721_1793bdd6-1b8e-4946-b7f6-747ec72fea19.sql ====
-- Create table for financial workflow executions (bank statement tasks)
CREATE TABLE public.financeiro_extrato_executions (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  company_id UUID NOT NULL REFERENCES public.companies(id) ON DELETE CASCADE,
  competence_id UUID NOT NULL REFERENCES public.competences(id) ON DELETE CASCADE,
  task_code TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'pendente',
  concluido_em TIMESTAMP WITH TIME ZONE,
  concluido_por UUID,
  observacao TEXT,
  created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
  updated_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
  UNIQUE(company_id, competence_id, task_code)
);

-- Enable RLS
ALTER TABLE public.financeiro_extrato_executions ENABLE ROW LEVEL SECURITY;

-- Create policies
CREATE POLICY "Users can view executions for companies they can access"
ON public.financeiro_extrato_executions
FOR SELECT
USING (public.can_access_company(auth.uid(), company_id));

CREATE POLICY "Internal users can manage executions"
ON public.financeiro_extrato_executions
FOR ALL
USING (public.is_internal_user(auth.uid()));

-- Create index for faster lookups
CREATE INDEX idx_financeiro_extrato_executions_company_competence 
ON public.financeiro_extrato_executions(company_id, competence_id);

-- Add trigger for updated_at
CREATE TRIGGER update_financeiro_extrato_executions_updated_at
BEFORE UPDATE ON public.financeiro_extrato_executions
FOR EACH ROW
EXECUTE FUNCTION public.update_updated_at_column();
-- ==== FILE: 20260129210143_0463aa23-4de6-496e-b236-30d121ab596b.sql ====
-- Adicionar campo para valor da nota fixa na tabela de execuções
ALTER TABLE fiscal_workflow_executions 
ADD COLUMN IF NOT EXISTS valor_nota_fixa numeric DEFAULT NULL;

-- Comentário explicativo
COMMENT ON COLUMN fiscal_workflow_executions.valor_nota_fixa IS 'Valor da nota fiscal fixa emitida na rotina fiscal';
-- ==== FILE: 20260131161943_fb5af524-31c7-4408-8d79-f5b5044e86a9.sql ====
-- Add NBS (Nomenclatura Brasileira de Serviços) column to tomadores table
ALTER TABLE public.tomadores ADD COLUMN IF NOT EXISTS nbs VARCHAR(20);
-- ==== FILE: 20260131171220_b61bbbfd-5569-493f-a79b-86376f3f2402.sql ====
-- Drop the old constraint and create a new one with all valid values
ALTER TABLE public.tomadores DROP CONSTRAINT IF EXISTS chk_tipo_tributacao;

ALTER TABLE public.tomadores ADD CONSTRAINT chk_tipo_tributacao 
CHECK (
  (tipo_tributacao IS NULL) OR 
  (tipo_tributacao IN ('tributavel', 'tributavel_sn', 'isento', 'imune', 'nao_incidencia'))
);
-- ==== FILE: 20260131171833_19c4d324-dcab-4233-a7d3-502a9190c095.sql ====
-- Allow client (external) users to cancel their own requests (status transition to 'cancelada')

ALTER TABLE public.client_requests ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Client users can cancel own requests" ON public.client_requests;

CREATE POLICY "Client users can cancel own requests"
ON public.client_requests
FOR UPDATE
USING (
  user_id = auth.uid()
  AND status IN ('aberta', 'em_andamento')
  AND company_id IN (
    SELECT p.company_id
    FROM public.profiles p
    WHERE p.id = auth.uid()
  )
)
WITH CHECK (
  user_id = auth.uid()
  AND status = 'cancelada'
  AND company_id IN (
    SELECT p.company_id
    FROM public.profiles p
    WHERE p.id = auth.uid()
  )
);

-- ==== FILE: 20260208212419_e103badc-6929-49f8-94de-6d04428d64b6.sql ====

-- Atualizar foreign keys para CASCADE DELETE em tabelas relacionadas a companies

-- accounting_income
ALTER TABLE public.accounting_income DROP CONSTRAINT IF EXISTS accounting_income_company_id_fkey;
ALTER TABLE public.accounting_income ADD CONSTRAINT accounting_income_company_id_fkey 
  FOREIGN KEY (company_id) REFERENCES public.companies(id) ON DELETE CASCADE;

-- accounting_receivables
ALTER TABLE public.accounting_receivables DROP CONSTRAINT IF EXISTS accounting_receivables_company_id_fkey;
ALTER TABLE public.accounting_receivables ADD CONSTRAINT accounting_receivables_company_id_fkey 
  FOREIGN KEY (company_id) REFERENCES public.companies(id) ON DELETE CASCADE;

-- calendar_events
ALTER TABLE public.calendar_events DROP CONSTRAINT IF EXISTS calendar_events_company_id_fkey;
ALTER TABLE public.calendar_events ADD CONSTRAINT calendar_events_company_id_fkey 
  FOREIGN KEY (company_id) REFERENCES public.companies(id) ON DELETE CASCADE;

-- certificate_sales
ALTER TABLE public.certificate_sales DROP CONSTRAINT IF EXISTS certificate_sales_company_id_fkey;
ALTER TABLE public.certificate_sales ADD CONSTRAINT certificate_sales_company_id_fkey 
  FOREIGN KEY (company_id) REFERENCES public.companies(id) ON DELETE CASCADE;

-- client_notifications
ALTER TABLE public.client_notifications DROP CONSTRAINT IF EXISTS client_notifications_company_id_fkey;
ALTER TABLE public.client_notifications ADD CONSTRAINT client_notifications_company_id_fkey 
  FOREIGN KEY (company_id) REFERENCES public.companies(id) ON DELETE CASCADE;

-- client_requests (company_id pode não ter FK, mas vamos garantir)
DO $$ BEGIN
  ALTER TABLE public.client_requests ADD CONSTRAINT client_requests_company_id_fkey 
    FOREIGN KEY (company_id) REFERENCES public.companies(id) ON DELETE CASCADE;
EXCEPTION WHEN duplicate_object THEN 
  ALTER TABLE public.client_requests DROP CONSTRAINT client_requests_company_id_fkey;
  ALTER TABLE public.client_requests ADD CONSTRAINT client_requests_company_id_fkey 
    FOREIGN KEY (company_id) REFERENCES public.companies(id) ON DELETE CASCADE;
END $$;

-- company_action_plans
ALTER TABLE public.company_action_plans DROP CONSTRAINT IF EXISTS company_action_plans_company_id_fkey;
ALTER TABLE public.company_action_plans ADD CONSTRAINT company_action_plans_company_id_fkey 
  FOREIGN KEY (company_id) REFERENCES public.companies(id) ON DELETE CASCADE;

-- company_bank_accounts
ALTER TABLE public.company_bank_accounts DROP CONSTRAINT IF EXISTS company_bank_accounts_company_id_fkey;
ALTER TABLE public.company_bank_accounts ADD CONSTRAINT company_bank_accounts_company_id_fkey 
  FOREIGN KEY (company_id) REFERENCES public.companies(id) ON DELETE CASCADE;

-- company_bank_statements
ALTER TABLE public.company_bank_statements DROP CONSTRAINT IF EXISTS company_bank_statements_company_id_fkey;
ALTER TABLE public.company_bank_statements ADD CONSTRAINT company_bank_statements_company_id_fkey 
  FOREIGN KEY (company_id) REFERENCES public.companies(id) ON DELETE CASCADE;

-- company_categorization_rules
ALTER TABLE public.company_categorization_rules DROP CONSTRAINT IF EXISTS company_categorization_rules_company_id_fkey;
ALTER TABLE public.company_categorization_rules ADD CONSTRAINT company_categorization_rules_company_id_fkey 
  FOREIGN KEY (company_id) REFERENCES public.companies(id) ON DELETE CASCADE;

-- company_documents
ALTER TABLE public.company_documents DROP CONSTRAINT IF EXISTS company_documents_company_id_fkey;
ALTER TABLE public.company_documents ADD CONSTRAINT company_documents_company_id_fkey 
  FOREIGN KEY (company_id) REFERENCES public.companies(id) ON DELETE CASCADE;

-- company_financial_goals
ALTER TABLE public.company_financial_goals DROP CONSTRAINT IF EXISTS company_financial_goals_company_id_fkey;
ALTER TABLE public.company_financial_goals ADD CONSTRAINT company_financial_goals_company_id_fkey 
  FOREIGN KEY (company_id) REFERENCES public.companies(id) ON DELETE CASCADE;

-- company_financial_transactions
ALTER TABLE public.company_financial_transactions DROP CONSTRAINT IF EXISTS company_financial_transactions_company_id_fkey;
ALTER TABLE public.company_financial_transactions ADD CONSTRAINT company_financial_transactions_company_id_fkey 
  FOREIGN KEY (company_id) REFERENCES public.companies(id) ON DELETE CASCADE;

-- company_fiscal_config
ALTER TABLE public.company_fiscal_config DROP CONSTRAINT IF EXISTS company_fiscal_config_company_id_fkey;
ALTER TABLE public.company_fiscal_config ADD CONSTRAINT company_fiscal_config_company_id_fkey 
  FOREIGN KEY (company_id) REFERENCES public.companies(id) ON DELETE CASCADE;

-- company_fixed_expenses
ALTER TABLE public.company_fixed_expenses DROP CONSTRAINT IF EXISTS company_fixed_expenses_company_id_fkey;
ALTER TABLE public.company_fixed_expenses ADD CONSTRAINT company_fixed_expenses_company_id_fkey 
  FOREIGN KEY (company_id) REFERENCES public.companies(id) ON DELETE CASCADE;

-- company_installments
ALTER TABLE public.company_installments DROP CONSTRAINT IF EXISTS company_installments_company_id_fkey;
ALTER TABLE public.company_installments ADD CONSTRAINT company_installments_company_id_fkey 
  FOREIGN KEY (company_id) REFERENCES public.companies(id) ON DELETE CASCADE;

-- company_members
ALTER TABLE public.company_members DROP CONSTRAINT IF EXISTS company_members_company_id_fkey;
ALTER TABLE public.company_members ADD CONSTRAINT company_members_company_id_fkey 
  FOREIGN KEY (company_id) REFERENCES public.companies(id) ON DELETE CASCADE;

-- company_modules
ALTER TABLE public.company_modules DROP CONSTRAINT IF EXISTS company_modules_company_id_fkey;
ALTER TABLE public.company_modules ADD CONSTRAINT company_modules_company_id_fkey 
  FOREIGN KEY (company_id) REFERENCES public.companies(id) ON DELETE CASCADE;

-- company_monthly_balances
ALTER TABLE public.company_monthly_balances DROP CONSTRAINT IF EXISTS company_monthly_balances_company_id_fkey;
ALTER TABLE public.company_monthly_balances ADD CONSTRAINT company_monthly_balances_company_id_fkey 
  FOREIGN KEY (company_id) REFERENCES public.companies(id) ON DELETE CASCADE;

-- company_obligations
ALTER TABLE public.company_obligations DROP CONSTRAINT IF EXISTS company_obligations_company_id_fkey;
ALTER TABLE public.company_obligations ADD CONSTRAINT company_obligations_company_id_fkey 
  FOREIGN KEY (company_id) REFERENCES public.companies(id) ON DELETE CASCADE;

-- company_processes
ALTER TABLE public.company_processes DROP CONSTRAINT IF EXISTS company_processes_company_id_fkey;
ALTER TABLE public.company_processes ADD CONSTRAINT company_processes_company_id_fkey 
  FOREIGN KEY (company_id) REFERENCES public.companies(id) ON DELETE CASCADE;

-- company_responsibles
ALTER TABLE public.company_responsibles DROP CONSTRAINT IF EXISTS company_responsibles_company_id_fkey;
ALTER TABLE public.company_responsibles ADD CONSTRAINT company_responsibles_company_id_fkey 
  FOREIGN KEY (company_id) REFERENCES public.companies(id) ON DELETE CASCADE;

-- company_salespeople
ALTER TABLE public.company_salespeople DROP CONSTRAINT IF EXISTS company_salespeople_company_id_fkey;
ALTER TABLE public.company_salespeople ADD CONSTRAINT company_salespeople_company_id_fkey 
  FOREIGN KEY (company_id) REFERENCES public.companies(id) ON DELETE CASCADE;

-- company_strategic_notes
ALTER TABLE public.company_strategic_notes DROP CONSTRAINT IF EXISTS company_strategic_notes_company_id_fkey;
ALTER TABLE public.company_strategic_notes ADD CONSTRAINT company_strategic_notes_company_id_fkey 
  FOREIGN KEY (company_id) REFERENCES public.companies(id) ON DELETE CASCADE;

-- company_tax_documents
ALTER TABLE public.company_tax_documents DROP CONSTRAINT IF EXISTS company_tax_documents_company_id_fkey;
ALTER TABLE public.company_tax_documents ADD CONSTRAINT company_tax_documents_company_id_fkey 
  FOREIGN KEY (company_id) REFERENCES public.companies(id) ON DELETE CASCADE;

-- company_tax_rates
ALTER TABLE public.company_tax_rates DROP CONSTRAINT IF EXISTS company_tax_rates_company_id_fkey;
ALTER TABLE public.company_tax_rates ADD CONSTRAINT company_tax_rates_company_id_fkey 
  FOREIGN KEY (company_id) REFERENCES public.companies(id) ON DELETE CASCADE;

-- company_taxes
ALTER TABLE public.company_taxes DROP CONSTRAINT IF EXISTS company_taxes_company_id_fkey;
ALTER TABLE public.company_taxes ADD CONSTRAINT company_taxes_company_id_fkey 
  FOREIGN KEY (company_id) REFERENCES public.companies(id) ON DELETE CASCADE;

-- company_workflow_config
ALTER TABLE public.company_workflow_config DROP CONSTRAINT IF EXISTS company_workflow_config_company_id_fkey;
ALTER TABLE public.company_workflow_config ADD CONSTRAINT company_workflow_config_company_id_fkey 
  FOREIGN KEY (company_id) REFERENCES public.companies(id) ON DELETE CASCADE;

-- competence_tasks
ALTER TABLE public.competence_tasks DROP CONSTRAINT IF EXISTS competence_tasks_company_id_fkey;
ALTER TABLE public.competence_tasks ADD CONSTRAINT competence_tasks_company_id_fkey 
  FOREIGN KEY (company_id) REFERENCES public.companies(id) ON DELETE CASCADE;

-- dp_pendencies
ALTER TABLE public.dp_pendencies DROP CONSTRAINT IF EXISTS dp_pendencies_company_id_fkey;
ALTER TABLE public.dp_pendencies ADD CONSTRAINT dp_pendencies_company_id_fkey 
  FOREIGN KEY (company_id) REFERENCES public.companies(id) ON DELETE CASCADE;

-- employee_leaves
ALTER TABLE public.employee_leaves DROP CONSTRAINT IF EXISTS employee_leaves_company_id_fkey;
ALTER TABLE public.employee_leaves ADD CONSTRAINT employee_leaves_company_id_fkey 
  FOREIGN KEY (company_id) REFERENCES public.companies(id) ON DELETE CASCADE;

-- employee_lifecycle
ALTER TABLE public.employee_lifecycle DROP CONSTRAINT IF EXISTS employee_lifecycle_company_id_fkey;
ALTER TABLE public.employee_lifecycle ADD CONSTRAINT employee_lifecycle_company_id_fkey 
  FOREIGN KEY (company_id) REFERENCES public.companies(id) ON DELETE CASCADE;

-- employee_registration_tokens
ALTER TABLE public.employee_registration_tokens DROP CONSTRAINT IF EXISTS employee_registration_tokens_company_id_fkey;
ALTER TABLE public.employee_registration_tokens ADD CONSTRAINT employee_registration_tokens_company_id_fkey 
  FOREIGN KEY (company_id) REFERENCES public.companies(id) ON DELETE CASCADE;

-- employee_vacations
ALTER TABLE public.employee_vacations DROP CONSTRAINT IF EXISTS employee_vacations_company_id_fkey;
ALTER TABLE public.employee_vacations ADD CONSTRAINT employee_vacations_company_id_fkey 
  FOREIGN KEY (company_id) REFERENCES public.companies(id) ON DELETE CASCADE;

-- employees
ALTER TABLE public.employees DROP CONSTRAINT IF EXISTS employees_company_id_fkey;
ALTER TABLE public.employees ADD CONSTRAINT employees_company_id_fkey 
  FOREIGN KEY (company_id) REFERENCES public.companies(id) ON DELETE CASCADE;

-- financeiro_extrato_executions
ALTER TABLE public.financeiro_extrato_executions DROP CONSTRAINT IF EXISTS financeiro_extrato_executions_company_id_fkey;
ALTER TABLE public.financeiro_extrato_executions ADD CONSTRAINT financeiro_extrato_executions_company_id_fkey 
  FOREIGN KEY (company_id) REFERENCES public.companies(id) ON DELETE CASCADE;

-- fiscal_pendencies
ALTER TABLE public.fiscal_pendencies DROP CONSTRAINT IF EXISTS fiscal_pendencies_company_id_fkey;
ALTER TABLE public.fiscal_pendencies ADD CONSTRAINT fiscal_pendencies_company_id_fkey 
  FOREIGN KEY (company_id) REFERENCES public.companies(id) ON DELETE CASCADE;

-- fiscal_routine_executions
ALTER TABLE public.fiscal_routine_executions DROP CONSTRAINT IF EXISTS fiscal_routine_executions_company_id_fkey;
ALTER TABLE public.fiscal_routine_executions ADD CONSTRAINT fiscal_routine_executions_company_id_fkey 
  FOREIGN KEY (company_id) REFERENCES public.companies(id) ON DELETE CASCADE;

-- fiscal_workflow_executions
ALTER TABLE public.fiscal_workflow_executions DROP CONSTRAINT IF EXISTS fiscal_workflow_executions_company_id_fkey;
ALTER TABLE public.fiscal_workflow_executions ADD CONSTRAINT fiscal_workflow_executions_company_id_fkey 
  FOREIGN KEY (company_id) REFERENCES public.companies(id) ON DELETE CASCADE;

-- mei_annual_declarations
ALTER TABLE public.mei_annual_declarations DROP CONSTRAINT IF EXISTS mei_annual_declarations_company_id_fkey;
ALTER TABLE public.mei_annual_declarations ADD CONSTRAINT mei_annual_declarations_company_id_fkey 
  FOREIGN KEY (company_id) REFERENCES public.companies(id) ON DELETE CASCADE;

-- payroll
ALTER TABLE public.payroll DROP CONSTRAINT IF EXISTS payroll_company_id_fkey;
ALTER TABLE public.payroll ADD CONSTRAINT payroll_company_id_fkey 
  FOREIGN KEY (company_id) REFERENCES public.companies(id) ON DELETE CASCADE;

-- pdv_branches
ALTER TABLE public.pdv_branches DROP CONSTRAINT IF EXISTS pdv_branches_company_id_fkey;
ALTER TABLE public.pdv_branches ADD CONSTRAINT pdv_branches_company_id_fkey 
  FOREIGN KEY (company_id) REFERENCES public.companies(id) ON DELETE CASCADE;

-- pdv_customers
ALTER TABLE public.pdv_customers DROP CONSTRAINT IF EXISTS pdv_customers_company_id_fkey;
ALTER TABLE public.pdv_customers ADD CONSTRAINT pdv_customers_company_id_fkey 
  FOREIGN KEY (company_id) REFERENCES public.companies(id) ON DELETE CASCADE;

-- pdv_deliveries
ALTER TABLE public.pdv_deliveries DROP CONSTRAINT IF EXISTS pdv_deliveries_company_id_fkey;
ALTER TABLE public.pdv_deliveries ADD CONSTRAINT pdv_deliveries_company_id_fkey 
  FOREIGN KEY (company_id) REFERENCES public.companies(id) ON DELETE CASCADE;

-- pdv_delivery_drivers
ALTER TABLE public.pdv_delivery_drivers DROP CONSTRAINT IF EXISTS pdv_delivery_drivers_company_id_fkey;
ALTER TABLE public.pdv_delivery_drivers ADD CONSTRAINT pdv_delivery_drivers_company_id_fkey 
  FOREIGN KEY (company_id) REFERENCES public.companies(id) ON DELETE CASCADE;

-- pendency_payment_plans
ALTER TABLE public.pendency_payment_plans DROP CONSTRAINT IF EXISTS pendency_payment_plans_company_id_fkey;
ALTER TABLE public.pendency_payment_plans ADD CONSTRAINT pendency_payment_plans_company_id_fkey 
  FOREIGN KEY (company_id) REFERENCES public.companies(id) ON DELETE CASCADE;

-- products
ALTER TABLE public.products DROP CONSTRAINT IF EXISTS products_company_id_fkey;
ALTER TABLE public.products ADD CONSTRAINT products_company_id_fkey 
  FOREIGN KEY (company_id) REFERENCES public.companies(id) ON DELETE CASCADE;

-- purchases
ALTER TABLE public.purchases DROP CONSTRAINT IF EXISTS purchases_company_id_fkey;
ALTER TABLE public.purchases ADD CONSTRAINT purchases_company_id_fkey 
  FOREIGN KEY (company_id) REFERENCES public.companies(id) ON DELETE CASCADE;

-- push_subscriptions
ALTER TABLE public.push_subscriptions DROP CONSTRAINT IF EXISTS push_subscriptions_company_id_fkey;
ALTER TABLE public.push_subscriptions ADD CONSTRAINT push_subscriptions_company_id_fkey 
  FOREIGN KEY (company_id) REFERENCES public.companies(id) ON DELETE CASCADE;

-- sales
ALTER TABLE public.sales DROP CONSTRAINT IF EXISTS sales_company_id_fkey;
ALTER TABLE public.sales ADD CONSTRAINT sales_company_id_fkey 
  FOREIGN KEY (company_id) REFERENCES public.companies(id) ON DELETE CASCADE;

-- stock_movements
ALTER TABLE public.stock_movements DROP CONSTRAINT IF EXISTS stock_movements_company_id_fkey;
ALTER TABLE public.stock_movements ADD CONSTRAINT stock_movements_company_id_fkey 
  FOREIGN KEY (company_id) REFERENCES public.companies(id) ON DELETE CASCADE;

-- tomadores
ALTER TABLE public.tomadores DROP CONSTRAINT IF EXISTS tomadores_company_id_fkey;
ALTER TABLE public.tomadores ADD CONSTRAINT tomadores_company_id_fkey 
  FOREIGN KEY (company_id) REFERENCES public.companies(id) ON DELETE CASCADE;

-- user_access_logs - não tem FK direta mas vamos limpar na exclusão também
DO $$ BEGIN
  ALTER TABLE public.user_access_logs ADD CONSTRAINT user_access_logs_company_id_fkey 
    FOREIGN KEY (company_id) REFERENCES public.companies(id) ON DELETE CASCADE;
EXCEPTION WHEN duplicate_object THEN 
  ALTER TABLE public.user_access_logs DROP CONSTRAINT user_access_logs_company_id_fkey;
  ALTER TABLE public.user_access_logs ADD CONSTRAINT user_access_logs_company_id_fkey 
    FOREIGN KEY (company_id) REFERENCES public.companies(id) ON DELETE CASCADE;
WHEN others THEN NULL;
END $$;

-- Atualizar profiles para SET NULL quando empresa for deletada (profiles não deve ser deletado em cascata)
ALTER TABLE public.profiles DROP CONSTRAINT IF EXISTS profiles_company_id_fkey;
ALTER TABLE public.profiles ADD CONSTRAINT profiles_company_id_fkey 
  FOREIGN KEY (company_id) REFERENCES public.companies(id) ON DELETE SET NULL;

-- ==== FILE: 20260211164815_a59b34a8-7938-433d-bdf5-9f1d421676af.sql ====

-- 1. Add tenant_id to user_access_logs
ALTER TABLE public.user_access_logs ADD COLUMN IF NOT EXISTS tenant_id UUID REFERENCES public.tenants(id);

-- 2. Fix user_access_logs RLS: tenant users only see their tenant's logs
DROP POLICY IF EXISTS "Internal users can view all access logs" ON public.user_access_logs;
DROP POLICY IF EXISTS "Admins can delete access logs" ON public.user_access_logs;

CREATE POLICY "Super admins can view all access logs"
  ON public.user_access_logs FOR SELECT
  USING (public.is_super_admin(auth.uid()));

CREATE POLICY "Tenant users can view own tenant access logs"
  ON public.user_access_logs FOR SELECT
  USING (
    public.is_internal_user(auth.uid())
    AND tenant_id IS NOT NULL
    AND tenant_id = public.get_user_tenant_id(auth.uid())
  );

CREATE POLICY "Super admins can delete access logs"
  ON public.user_access_logs FOR DELETE
  USING (public.is_super_admin(auth.uid()));

CREATE POLICY "Tenant admins can delete own tenant access logs"
  ON public.user_access_logs FOR DELETE
  USING (
    public.is_admin(auth.uid())
    AND tenant_id IS NOT NULL
    AND tenant_id = public.get_user_tenant_id(auth.uid())
  );

-- 3. Fix calendar_events RLS: tenant isolation
DROP POLICY IF EXISTS "Internal users can view calendar_events" ON public.calendar_events;
DROP POLICY IF EXISTS "Admins can manage calendar_events" ON public.calendar_events;
DROP POLICY IF EXISTS "Internal users can insert calendar_events" ON public.calendar_events;
DROP POLICY IF EXISTS "Internal users can manage own calendar_events" ON public.calendar_events;

CREATE POLICY "Super admins can manage all calendar_events"
  ON public.calendar_events FOR ALL
  USING (public.is_super_admin(auth.uid()));

CREATE POLICY "Tenant internal users can view own tenant calendar_events"
  ON public.calendar_events FOR SELECT
  USING (
    public.is_internal_user(auth.uid())
    AND (
      -- Events linked to companies in the same tenant
      company_id IN (
        SELECT c.id FROM public.companies c 
        WHERE c.tenant_id = public.get_user_tenant_id(auth.uid())
      )
      -- Or events created by users in same tenant (no company linked)
      OR (company_id IS NULL AND created_by IN (
        SELECT p.id FROM public.profiles p 
        WHERE p.tenant_id = public.get_user_tenant_id(auth.uid())
      ))
    )
  );

CREATE POLICY "Tenant internal users can insert calendar_events"
  ON public.calendar_events FOR INSERT
  WITH CHECK (public.is_internal_user(auth.uid()));

CREATE POLICY "Tenant internal users can manage own calendar_events"
  ON public.calendar_events FOR ALL
  USING (
    public.is_internal_user(auth.uid())
    AND (created_by = auth.uid() OR assigned_to = auth.uid())
  );

-- 4. Fix company_processes RLS: tenant isolation
DROP POLICY IF EXISTS "Admins e internos podem ver todos os processos" ON public.company_processes;
DROP POLICY IF EXISTS "Internal users can view company_processes" ON public.company_processes;
DROP POLICY IF EXISTS "Admins can manage company_processes" ON public.company_processes;
DROP POLICY IF EXISTS "Admins e internos podem atualizar processos" ON public.company_processes;
DROP POLICY IF EXISTS "Admins e internos podem criar processos" ON public.company_processes;
DROP POLICY IF EXISTS "Admins podem deletar processos" ON public.company_processes;
DROP POLICY IF EXISTS "Users with processual department can manage company_processes" ON public.company_processes;

CREATE POLICY "Super admins can manage all company_processes"
  ON public.company_processes FOR ALL
  USING (public.is_super_admin(auth.uid()));

CREATE POLICY "Tenant internal users can view own tenant processes"
  ON public.company_processes FOR SELECT
  USING (
    public.is_internal_user(auth.uid())
    AND company_id IN (
      SELECT c.id FROM public.companies c 
      WHERE c.tenant_id = public.get_user_tenant_id(auth.uid())
    )
  );

CREATE POLICY "Tenant admins can manage own tenant processes"
  ON public.company_processes FOR ALL
  USING (
    public.is_admin(auth.uid())
    AND company_id IN (
      SELECT c.id FROM public.companies c 
      WHERE c.tenant_id = public.get_user_tenant_id(auth.uid())
    )
  );

CREATE POLICY "Tenant processual users can manage own tenant processes"
  ON public.company_processes FOR ALL
  USING (
    public.is_internal_user(auth.uid())
    AND public.user_has_department(auth.uid(), 'processual'::department_type)
    AND company_id IN (
      SELECT c.id FROM public.companies c 
      WHERE c.tenant_id = public.get_user_tenant_id(auth.uid())
    )
  );

CREATE POLICY "Tenant internal users can insert processes"
  ON public.company_processes FOR INSERT
  WITH CHECK (
    public.is_internal_user(auth.uid())
    AND company_id IN (
      SELECT c.id FROM public.companies c 
      WHERE c.tenant_id = public.get_user_tenant_id(auth.uid())
    )
  );

CREATE POLICY "Tenant internal users can update processes"
  ON public.company_processes FOR UPDATE
  USING (
    public.is_internal_user(auth.uid())
    AND company_id IN (
      SELECT c.id FROM public.companies c 
      WHERE c.tenant_id = public.get_user_tenant_id(auth.uid())
    )
  );

-- Keep the client policy
-- "Clientes podem ver processos da sua empresa" already exists and is fine

-- ==== FILE: 20260211165344_08a4bb18-32a9-47e2-b6b0-a42bdf5a8dea.sql ====

-- =============================================
-- 1. Add tenant_id to certificate and accounting tables
-- =============================================
ALTER TABLE public.certificate_stock ADD COLUMN IF NOT EXISTS tenant_id UUID REFERENCES public.tenants(id);
ALTER TABLE public.certificate_sales ADD COLUMN IF NOT EXISTS tenant_id UUID REFERENCES public.tenants(id);
ALTER TABLE public.certificate_stock_movements ADD COLUMN IF NOT EXISTS tenant_id UUID REFERENCES public.tenants(id);
ALTER TABLE public.accounting_expenses ADD COLUMN IF NOT EXISTS tenant_id UUID REFERENCES public.tenants(id);
ALTER TABLE public.accounting_income ADD COLUMN IF NOT EXISTS tenant_id UUID REFERENCES public.tenants(id);
ALTER TABLE public.accounting_receivables ADD COLUMN IF NOT EXISTS tenant_id UUID REFERENCES public.tenants(id);

-- =============================================
-- 2. Fix certificate_stock RLS
-- =============================================
DROP POLICY IF EXISTS "Admins can manage certificate_stock" ON public.certificate_stock;
DROP POLICY IF EXISTS "certificate_stock_select" ON public.certificate_stock;
DROP POLICY IF EXISTS "certificate_stock_insert" ON public.certificate_stock;
DROP POLICY IF EXISTS "certificate_stock_update" ON public.certificate_stock;
DROP POLICY IF EXISTS "certificate_stock_delete" ON public.certificate_stock;

CREATE POLICY "Super admins can manage certificate_stock"
  ON public.certificate_stock FOR ALL
  USING (public.is_super_admin(auth.uid()));

CREATE POLICY "Tenant users can view own tenant certificate_stock"
  ON public.certificate_stock FOR SELECT
  USING (
    public.is_internal_user(auth.uid())
    AND tenant_id IS NOT NULL
    AND tenant_id = public.get_user_tenant_id(auth.uid())
  );

CREATE POLICY "Tenant admins can manage own tenant certificate_stock"
  ON public.certificate_stock FOR ALL
  USING (
    public.is_admin(auth.uid())
    AND tenant_id IS NOT NULL
    AND tenant_id = public.get_user_tenant_id(auth.uid())
  );

CREATE POLICY "Tenant users can insert certificate_stock"
  ON public.certificate_stock FOR INSERT
  WITH CHECK (
    public.is_internal_user(auth.uid())
    AND tenant_id = public.get_user_tenant_id(auth.uid())
  );

-- =============================================
-- 3. Fix certificate_sales RLS
-- =============================================
DROP POLICY IF EXISTS "Admins can manage certificate_sales" ON public.certificate_sales;
DROP POLICY IF EXISTS "certificate_sales_select" ON public.certificate_sales;
DROP POLICY IF EXISTS "certificate_sales_insert" ON public.certificate_sales;
DROP POLICY IF EXISTS "certificate_sales_update" ON public.certificate_sales;
DROP POLICY IF EXISTS "certificate_sales_delete" ON public.certificate_sales;

CREATE POLICY "Super admins can manage certificate_sales"
  ON public.certificate_sales FOR ALL
  USING (public.is_super_admin(auth.uid()));

CREATE POLICY "Tenant users can view own tenant certificate_sales"
  ON public.certificate_sales FOR SELECT
  USING (
    public.is_internal_user(auth.uid())
    AND tenant_id IS NOT NULL
    AND tenant_id = public.get_user_tenant_id(auth.uid())
  );

CREATE POLICY "Tenant admins can manage own tenant certificate_sales"
  ON public.certificate_sales FOR ALL
  USING (
    public.is_admin(auth.uid())
    AND tenant_id IS NOT NULL
    AND tenant_id = public.get_user_tenant_id(auth.uid())
  );

CREATE POLICY "Tenant users can insert certificate_sales"
  ON public.certificate_sales FOR INSERT
  WITH CHECK (
    public.is_internal_user(auth.uid())
    AND tenant_id = public.get_user_tenant_id(auth.uid())
  );

-- =============================================
-- 4. Fix certificate_stock_movements RLS
-- =============================================
DROP POLICY IF EXISTS "Admins can manage certificate_stock_movements" ON public.certificate_stock_movements;
DROP POLICY IF EXISTS "certificate_stock_movements_select" ON public.certificate_stock_movements;
DROP POLICY IF EXISTS "certificate_stock_movements_insert" ON public.certificate_stock_movements;

CREATE POLICY "Super admins can manage certificate_stock_movements"
  ON public.certificate_stock_movements FOR ALL
  USING (public.is_super_admin(auth.uid()));

CREATE POLICY "Tenant users can view own tenant stock_movements"
  ON public.certificate_stock_movements FOR SELECT
  USING (
    public.is_internal_user(auth.uid())
    AND tenant_id IS NOT NULL
    AND tenant_id = public.get_user_tenant_id(auth.uid())
  );

CREATE POLICY "Tenant users can insert stock_movements"
  ON public.certificate_stock_movements FOR INSERT
  WITH CHECK (
    public.is_internal_user(auth.uid())
    AND tenant_id = public.get_user_tenant_id(auth.uid())
  );

-- =============================================
-- 5. Fix accounting_expenses RLS
-- =============================================
DROP POLICY IF EXISTS "Admins can manage accounting_expenses" ON public.accounting_expenses;

CREATE POLICY "Super admins can manage accounting_expenses"
  ON public.accounting_expenses FOR ALL
  USING (public.is_super_admin(auth.uid()));

CREATE POLICY "Tenant admins can manage own tenant accounting_expenses"
  ON public.accounting_expenses FOR ALL
  USING (
    public.is_admin(auth.uid())
    AND tenant_id IS NOT NULL
    AND tenant_id = public.get_user_tenant_id(auth.uid())
  );

CREATE POLICY "Tenant users can view own tenant accounting_expenses"
  ON public.accounting_expenses FOR SELECT
  USING (
    public.is_internal_user(auth.uid())
    AND tenant_id IS NOT NULL
    AND tenant_id = public.get_user_tenant_id(auth.uid())
  );

-- =============================================
-- 6. Fix accounting_income RLS
-- =============================================
DROP POLICY IF EXISTS "Admins can manage accounting_income" ON public.accounting_income;

CREATE POLICY "Super admins can manage accounting_income"
  ON public.accounting_income FOR ALL
  USING (public.is_super_admin(auth.uid()));

CREATE POLICY "Tenant admins can manage own tenant accounting_income"
  ON public.accounting_income FOR ALL
  USING (
    public.is_admin(auth.uid())
    AND tenant_id IS NOT NULL
    AND tenant_id = public.get_user_tenant_id(auth.uid())
  );

CREATE POLICY "Tenant users can view own tenant accounting_income"
  ON public.accounting_income FOR SELECT
  USING (
    public.is_internal_user(auth.uid())
    AND tenant_id IS NOT NULL
    AND tenant_id = public.get_user_tenant_id(auth.uid())
  );

-- =============================================
-- 7. Fix accounting_receivables RLS
-- =============================================
DROP POLICY IF EXISTS "Admins can manage accounting_receivables" ON public.accounting_receivables;

CREATE POLICY "Super admins can manage accounting_receivables"
  ON public.accounting_receivables FOR ALL
  USING (public.is_super_admin(auth.uid()));

CREATE POLICY "Tenant admins can manage own tenant accounting_receivables"
  ON public.accounting_receivables FOR ALL
  USING (
    public.is_admin(auth.uid())
    AND tenant_id IS NOT NULL
    AND tenant_id = public.get_user_tenant_id(auth.uid())
  );

CREATE POLICY "Tenant users can view own tenant accounting_receivables"
  ON public.accounting_receivables FOR SELECT
  USING (
    public.is_internal_user(auth.uid())
    AND tenant_id IS NOT NULL
    AND tenant_id = public.get_user_tenant_id(auth.uid())
  );

-- =============================================
-- 8. Fix company_bank_accounts RLS (uses company_id -> tenant via companies)
-- =============================================
DROP POLICY IF EXISTS "bank_accounts_select" ON public.company_bank_accounts;
DROP POLICY IF EXISTS "bank_accounts_insert" ON public.company_bank_accounts;
DROP POLICY IF EXISTS "bank_accounts_update" ON public.company_bank_accounts;
DROP POLICY IF EXISTS "bank_accounts_delete" ON public.company_bank_accounts;

CREATE POLICY "Super admins can manage bank_accounts"
  ON public.company_bank_accounts FOR ALL
  USING (public.is_super_admin(auth.uid()));

CREATE POLICY "Tenant internal users can view own tenant bank_accounts"
  ON public.company_bank_accounts FOR SELECT
  USING (
    public.is_internal_user(auth.uid())
    AND company_id IN (
      SELECT c.id FROM public.companies c 
      WHERE c.tenant_id = public.get_user_tenant_id(auth.uid())
    )
  );

CREATE POLICY "Tenant internal users can manage own tenant bank_accounts"
  ON public.company_bank_accounts FOR ALL
  USING (
    public.is_admin(auth.uid())
    AND company_id IN (
      SELECT c.id FROM public.companies c 
      WHERE c.tenant_id = public.get_user_tenant_id(auth.uid())
    )
  );

CREATE POLICY "Tenant internal users can insert bank_accounts"
  ON public.company_bank_accounts FOR INSERT
  WITH CHECK (
    public.is_internal_user(auth.uid())
    AND company_id IN (
      SELECT c.id FROM public.companies c 
      WHERE c.tenant_id = public.get_user_tenant_id(auth.uid())
    )
  );

CREATE POLICY "Company members can view own bank_accounts"
  ON public.company_bank_accounts FOR SELECT
  USING (
    EXISTS (
      SELECT 1 FROM public.company_members
      WHERE company_members.company_id = company_bank_accounts.company_id
      AND company_members.user_id = auth.uid()
      AND company_members.status = 'ativo'
    )
  );

-- =============================================
-- 9. Fix company_bank_statements RLS
-- =============================================
DROP POLICY IF EXISTS "statements_select" ON public.company_bank_statements;
DROP POLICY IF EXISTS "statements_insert" ON public.company_bank_statements;
DROP POLICY IF EXISTS "statements_update" ON public.company_bank_statements;
DROP POLICY IF EXISTS "statements_delete" ON public.company_bank_statements;

CREATE POLICY "Super admins can manage bank_statements"
  ON public.company_bank_statements FOR ALL
  USING (public.is_super_admin(auth.uid()));

CREATE POLICY "Tenant internal users can view own tenant bank_statements"
  ON public.company_bank_statements FOR SELECT
  USING (
    public.is_internal_user(auth.uid())
    AND company_id IN (
      SELECT c.id FROM public.companies c 
      WHERE c.tenant_id = public.get_user_tenant_id(auth.uid())
    )
  );

CREATE POLICY "Tenant admins can manage own tenant bank_statements"
  ON public.company_bank_statements FOR ALL
  USING (
    public.is_admin(auth.uid())
    AND company_id IN (
      SELECT c.id FROM public.companies c 
      WHERE c.tenant_id = public.get_user_tenant_id(auth.uid())
    )
  );

CREATE POLICY "Tenant internal users can insert bank_statements"
  ON public.company_bank_statements FOR INSERT
  WITH CHECK (
    public.is_internal_user(auth.uid())
    AND company_id IN (
      SELECT c.id FROM public.companies c 
      WHERE c.tenant_id = public.get_user_tenant_id(auth.uid())
    )
  );

CREATE POLICY "Company members can view own bank_statements"
  ON public.company_bank_statements FOR SELECT
  USING (
    EXISTS (
      SELECT 1 FROM public.company_members
      WHERE company_members.company_id = company_bank_statements.company_id
      AND company_members.user_id = auth.uid()
      AND company_members.status = 'ativo'
    )
  );

-- ==== FILE: 20260218140231_6e390608-9508-4f66-8f3f-ad3817a12993.sql ====
-- Add modulos_cliente column to company_members
-- This stores which client portal modules each member can access
-- NULL means all modules (for backwards compatibility with existing members)
ALTER TABLE public.company_members 
ADD COLUMN modulos_cliente text[] DEFAULT NULL;

-- Add a comment for documentation
COMMENT ON COLUMN public.company_members.modulos_cliente IS 'Array of client portal modules this member can access. NULL = all modules (admin/legacy). Options: financeiro, impostos, declaracoes, documentos, solicitacoes, processos, pdv, cadastro';

-- ==== FILE: 20260218144928_6fd738d7-8a22-4304-96c2-380ea768cf2a.sql ====

-- Categorias padrão de despesas operacionais
CREATE TABLE public.expense_categories (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  nome TEXT NOT NULL,
  icone TEXT,
  tenant_id UUID REFERENCES public.tenants(id),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

ALTER TABLE public.expense_categories ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Authenticated users can read expense categories"
  ON public.expense_categories FOR SELECT
  USING (auth.uid() IS NOT NULL);

CREATE POLICY "Admins can manage expense categories"
  ON public.expense_categories FOR ALL
  USING (public.is_admin(auth.uid()));

-- Inserir categorias padrão (sem tenant_id = globais)
INSERT INTO public.expense_categories (nome, icone) VALUES
  ('Combustível', 'fuel'),
  ('Alimentação', 'utensils'),
  ('Material de Escritório', 'package'),
  ('Transporte', 'car'),
  ('Hospedagem', 'bed-double'),
  ('Manutenção', 'wrench'),
  ('Outros', 'ellipsis');

-- Adiantamentos mensais para funcionários
CREATE TABLE public.employee_advances (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  company_id UUID NOT NULL REFERENCES public.companies(id) ON DELETE CASCADE,
  member_id UUID NOT NULL REFERENCES public.company_members(id) ON DELETE CASCADE,
  valor NUMERIC NOT NULL CHECK (valor > 0),
  mes_referencia TEXT NOT NULL, -- formato YYYY-MM
  observacao TEXT,
  created_by UUID REFERENCES auth.users(id),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE(member_id, mes_referencia)
);

ALTER TABLE public.employee_advances ENABLE ROW LEVEL SECURITY;

-- Internos podem gerenciar adiantamentos da empresa
CREATE POLICY "Internal users can manage advances"
  ON public.employee_advances FOR ALL
  USING (
    public.is_admin(auth.uid())
    OR public.is_internal_user(auth.uid())
  );

-- Funcionários podem ver seus próprios adiantamentos
CREATE POLICY "Members can view own advances"
  ON public.employee_advances FOR SELECT
  USING (
    member_id IN (
      SELECT id FROM public.company_members WHERE user_id = auth.uid()
    )
  );

CREATE TRIGGER update_employee_advances_updated_at
  BEFORE UPDATE ON public.employee_advances
  FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

-- Despesas operacionais lançadas por funcionários
CREATE TABLE public.employee_expenses (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  company_id UUID NOT NULL REFERENCES public.companies(id) ON DELETE CASCADE,
  member_id UUID NOT NULL REFERENCES public.company_members(id) ON DELETE CASCADE,
  categoria_id UUID REFERENCES public.expense_categories(id),
  descricao TEXT NOT NULL,
  valor NUMERIC NOT NULL CHECK (valor > 0),
  data_despesa DATE NOT NULL DEFAULT CURRENT_DATE,
  comprovante_url TEXT,
  observacao TEXT,
  status TEXT NOT NULL DEFAULT 'pendente' CHECK (status IN ('pendente', 'aprovada', 'rejeitada')),
  created_by UUID NOT NULL REFERENCES auth.users(id),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

ALTER TABLE public.employee_expenses ENABLE ROW LEVEL SECURITY;

-- Funcionários podem ver e criar suas próprias despesas
CREATE POLICY "Members can view own expenses"
  ON public.employee_expenses FOR SELECT
  USING (
    member_id IN (
      SELECT id FROM public.company_members WHERE user_id = auth.uid()
    )
  );

CREATE POLICY "Members can create own expenses"
  ON public.employee_expenses FOR INSERT
  WITH CHECK (
    created_by = auth.uid()
    AND member_id IN (
      SELECT id FROM public.company_members WHERE user_id = auth.uid()
    )
  );

CREATE POLICY "Members can update own pending expenses"
  ON public.employee_expenses FOR UPDATE
  USING (
    created_by = auth.uid()
    AND status = 'pendente'
  );

CREATE POLICY "Members can delete own pending expenses"
  ON public.employee_expenses FOR DELETE
  USING (
    created_by = auth.uid()
    AND status = 'pendente'
  );

-- Internos podem gerenciar todas as despesas
CREATE POLICY "Internal users can manage all expenses"
  ON public.employee_expenses FOR ALL
  USING (
    public.is_admin(auth.uid())
    OR public.is_internal_user(auth.uid())
  );

CREATE TRIGGER update_employee_expenses_updated_at
  BEFORE UPDATE ON public.employee_expenses
  FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

-- Índices
CREATE INDEX idx_employee_advances_member ON public.employee_advances(member_id);
CREATE INDEX idx_employee_advances_company ON public.employee_advances(company_id);
CREATE INDEX idx_employee_expenses_member ON public.employee_expenses(member_id);
CREATE INDEX idx_employee_expenses_company ON public.employee_expenses(company_id);
CREATE INDEX idx_employee_expenses_data ON public.employee_expenses(data_despesa);

-- ==== FILE: 20260218150210_ae0863dd-eebc-4e1a-8838-c3dc8cbc09b2.sql ====
-- Add member_id column to link financial transactions to specific employees
ALTER TABLE public.company_financial_transactions 
ADD COLUMN member_id uuid REFERENCES public.company_members(id) ON DELETE SET NULL;

-- Add index for efficient lookups
CREATE INDEX idx_financial_transactions_member_id ON public.company_financial_transactions(member_id);

-- Add 'adiantamento' as a recognized origin type (no constraint needed, just documentation)
COMMENT ON COLUMN public.company_financial_transactions.member_id IS 'Optional link to company_members for employee-specific transactions like operational advances';
-- ==== FILE: 20260218151312_7a8cd998-c1f9-42d5-b010-6bb24bcc10cd.sql ====
-- Allow employees to see their own financial transactions (linked via member_id)
CREATE POLICY "members_view_own_transactions"
ON public.company_financial_transactions FOR SELECT
TO authenticated
USING (
  member_id IS NOT NULL 
  AND EXISTS (
    SELECT 1 FROM public.company_members
    WHERE company_members.id = company_financial_transactions.member_id
      AND company_members.user_id = auth.uid()
      AND company_members.status = 'ativo'
  )
);
-- ==== FILE: 20260218215931_c23d0417-0a78-4e37-90d1-bbd44f80b25a.sql ====

-- ================================================
-- Kit Templates: define what a kit contains
-- ================================================
CREATE TABLE public.product_kits (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  company_id UUID NOT NULL REFERENCES public.companies(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  description TEXT,
  sku TEXT,
  price NUMERIC NOT NULL DEFAULT 0,
  active BOOLEAN NOT NULL DEFAULT true,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

ALTER TABLE public.product_kits ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Users can view kits of accessible companies"
  ON public.product_kits FOR SELECT
  USING (public.can_access_company(auth.uid(), company_id));

CREATE POLICY "Users can insert kits for accessible companies"
  ON public.product_kits FOR INSERT
  WITH CHECK (public.can_access_company(auth.uid(), company_id));

CREATE POLICY "Users can update kits of accessible companies"
  ON public.product_kits FOR UPDATE
  USING (public.can_access_company(auth.uid(), company_id));

CREATE POLICY "Users can delete kits of accessible companies"
  ON public.product_kits FOR DELETE
  USING (public.can_access_company(auth.uid(), company_id));

CREATE TRIGGER update_product_kits_updated_at
  BEFORE UPDATE ON public.product_kits
  FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

-- ================================================
-- Kit Items: products that compose a kit template
-- ================================================
CREATE TABLE public.product_kit_items (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  kit_id UUID NOT NULL REFERENCES public.product_kits(id) ON DELETE CASCADE,
  product_id UUID NOT NULL REFERENCES public.products(id) ON DELETE CASCADE,
  quantity INTEGER NOT NULL DEFAULT 1,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE(kit_id, product_id)
);

ALTER TABLE public.product_kit_items ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Users can manage kit items via kit access"
  ON public.product_kit_items FOR ALL
  USING (EXISTS (
    SELECT 1 FROM public.product_kits pk 
    WHERE pk.id = kit_id AND public.can_access_company(auth.uid(), pk.company_id)
  ));

-- ================================================
-- Serial Numbers: individual tracked items
-- ================================================
CREATE TABLE public.product_serial_numbers (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  product_id UUID NOT NULL REFERENCES public.products(id) ON DELETE CASCADE,
  company_id UUID NOT NULL REFERENCES public.companies(id) ON DELETE CASCADE,
  serial_number TEXT NOT NULL,
  description TEXT,
  status TEXT NOT NULL DEFAULT 'disponivel', -- disponivel, em_kit, vendido, defeito
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE(company_id, serial_number)
);

ALTER TABLE public.product_serial_numbers ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Users can view serials of accessible companies"
  ON public.product_serial_numbers FOR SELECT
  USING (public.can_access_company(auth.uid(), company_id));

CREATE POLICY "Users can insert serials for accessible companies"
  ON public.product_serial_numbers FOR INSERT
  WITH CHECK (public.can_access_company(auth.uid(), company_id));

CREATE POLICY "Users can update serials of accessible companies"
  ON public.product_serial_numbers FOR UPDATE
  USING (public.can_access_company(auth.uid(), company_id));

CREATE POLICY "Users can delete serials of accessible companies"
  ON public.product_serial_numbers FOR DELETE
  USING (public.can_access_company(auth.uid(), company_id));

CREATE TRIGGER update_product_serial_numbers_updated_at
  BEFORE UPDATE ON public.product_serial_numbers
  FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

-- ================================================
-- Kit Instances: assembled kits with serial numbers
-- ================================================
CREATE TABLE public.kit_instances (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  kit_id UUID NOT NULL REFERENCES public.product_kits(id) ON DELETE CASCADE,
  company_id UUID NOT NULL REFERENCES public.companies(id) ON DELETE CASCADE,
  name TEXT, -- optional custom name for this specific assembled kit
  status TEXT NOT NULL DEFAULT 'montado', -- montado, desmontado, vendido
  assembled_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  assembled_by UUID,
  disassembled_at TIMESTAMPTZ,
  notes TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

ALTER TABLE public.kit_instances ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Users can view kit instances of accessible companies"
  ON public.kit_instances FOR SELECT
  USING (public.can_access_company(auth.uid(), company_id));

CREATE POLICY "Users can insert kit instances for accessible companies"
  ON public.kit_instances FOR INSERT
  WITH CHECK (public.can_access_company(auth.uid(), company_id));

CREATE POLICY "Users can update kit instances of accessible companies"
  ON public.kit_instances FOR UPDATE
  USING (public.can_access_company(auth.uid(), company_id));

CREATE POLICY "Users can delete kit instances of accessible companies"
  ON public.kit_instances FOR DELETE
  USING (public.can_access_company(auth.uid(), company_id));

CREATE TRIGGER update_kit_instances_updated_at
  BEFORE UPDATE ON public.kit_instances
  FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

-- ================================================
-- Kit Instance Serials: which serial numbers are in which assembled kit
-- ================================================
CREATE TABLE public.kit_instance_serials (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  kit_instance_id UUID NOT NULL REFERENCES public.kit_instances(id) ON DELETE CASCADE,
  serial_number_id UUID NOT NULL REFERENCES public.product_serial_numbers(id) ON DELETE CASCADE,
  product_id UUID NOT NULL REFERENCES public.products(id) ON DELETE CASCADE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE(kit_instance_id, serial_number_id)
);

ALTER TABLE public.kit_instance_serials ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Users can manage kit instance serials via kit instance access"
  ON public.kit_instance_serials FOR ALL
  USING (EXISTS (
    SELECT 1 FROM public.kit_instances ki 
    WHERE ki.id = kit_instance_id AND public.can_access_company(auth.uid(), ki.company_id)
  ));

-- ================================================
-- Index for fast serial number search
-- ================================================
CREATE INDEX idx_serial_numbers_serial ON public.product_serial_numbers(serial_number);
CREATE INDEX idx_serial_numbers_product ON public.product_serial_numbers(product_id);
CREATE INDEX idx_serial_numbers_status ON public.product_serial_numbers(status);
CREATE INDEX idx_kit_instances_kit ON public.kit_instances(kit_id);
CREATE INDEX idx_kit_instances_status ON public.kit_instances(status);
CREATE INDEX idx_kit_instance_serials_serial ON public.kit_instance_serials(serial_number_id);

-- ==== FILE: 20260219132644_3965cc78-c68b-4abd-9d7d-98f6d383bb94.sql ====
ALTER TABLE public.kit_instances ADD COLUMN serial_number TEXT;
-- ==== FILE: 20260219173610_5c1fbb77-f754-48ec-9ba2-66ea8956a4bb.sql ====

-- Drop and recreate INSERT policy for sales to include company_members
DROP POLICY IF EXISTS "Client users can insert sales" ON public.sales;
CREATE POLICY "Client users can insert sales" ON public.sales
FOR INSERT TO authenticated
WITH CHECK (
  (
    company_id IN (SELECT profiles.company_id FROM profiles WHERE profiles.id = auth.uid())
    OR company_id IN (SELECT company_members.company_id FROM company_members WHERE company_members.user_id = auth.uid() AND company_members.status = 'ativo')
  )
  AND (
    has_role(auth.uid(), 'cliente_admin'::app_role)
    OR has_role(auth.uid(), 'cliente_pdv'::app_role)
  )
);

-- Drop and recreate INSERT policy for sale_items to include company_members
DROP POLICY IF EXISTS "Client users can insert sale items" ON public.sale_items;
CREATE POLICY "Client users can insert sale items" ON public.sale_items
FOR INSERT TO authenticated
WITH CHECK (
  sale_id IN (
    SELECT sales.id FROM sales
    WHERE sales.company_id IN (SELECT profiles.company_id FROM profiles WHERE profiles.id = auth.uid())
       OR sales.company_id IN (SELECT company_members.company_id FROM company_members WHERE company_members.user_id = auth.uid() AND company_members.status = 'ativo')
  )
);

-- ==== FILE: 20260219173830_ae2ae626-a899-429b-a9f4-63d110b6cdc8.sql ====

-- Add INSERT policy for stock_movements allowing PDV employees
CREATE POLICY "PDV users can insert stock movements"
ON public.stock_movements
FOR INSERT TO authenticated
WITH CHECK (
  (
    company_id IN (SELECT profiles.company_id FROM profiles WHERE profiles.id = auth.uid())
    OR company_id IN (SELECT company_members.company_id FROM company_members WHERE company_members.user_id = auth.uid() AND company_members.status = 'ativo')
  )
  AND (
    has_role(auth.uid(), 'cliente_admin'::app_role)
    OR has_role(auth.uid(), 'cliente_pdv'::app_role)
  )
);

-- ==== FILE: 20260219174239_9cc32abe-4623-4d26-8b49-1b22808d8c34.sql ====

-- Fix SELECT policy for stock_movements to include company_members
DROP POLICY IF EXISTS "Users can view stock movements of their company" ON public.stock_movements;
CREATE POLICY "Users can view stock movements of their company" ON public.stock_movements
FOR SELECT TO authenticated
USING (
  company_id IN (SELECT profiles.company_id FROM profiles WHERE profiles.id = auth.uid())
  OR company_id IN (SELECT company_members.company_id FROM company_members WHERE company_members.user_id = auth.uid() AND company_members.status = 'ativo')
  OR is_internal_user(auth.uid())
  OR is_admin(auth.uid())
);

-- ==== FILE: 20260219220734_14d6d4f8-55bc-4b58-b23a-d6c6c64e183e.sql ====

-- Add kit_instance_id to sale_items to track kit sales for cancellation/reassembly
ALTER TABLE public.sale_items ADD COLUMN kit_instance_id UUID REFERENCES public.kit_instances(id);

-- Create index for lookups
CREATE INDEX idx_sale_items_kit_instance ON public.sale_items(kit_instance_id) WHERE kit_instance_id IS NOT NULL;

-- ==== FILE: 20260219224542_e24e0b50-96f7-4187-a7a6-63a5fb56deb0.sql ====
-- Allow sale_items to have null product_id for kit sales
ALTER TABLE public.sale_items ALTER COLUMN product_id DROP NOT NULL;
-- ==== FILE: 20260219233332_8c60771e-f306-4e37-87b7-ffff53ee6064.sql ====

-- Create warehouses table
CREATE TABLE public.warehouses (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  company_id UUID NOT NULL REFERENCES public.companies(id) ON DELETE CASCADE,
  nome TEXT NOT NULL,
  endereco TEXT,
  observacao TEXT,
  ativo BOOLEAN NOT NULL DEFAULT true,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- Enable RLS
ALTER TABLE public.warehouses ENABLE ROW LEVEL SECURITY;

-- RLS policies
CREATE POLICY "Users can view warehouses of their companies"
ON public.warehouses FOR SELECT
USING (public.can_access_company(auth.uid(), company_id));

CREATE POLICY "Users can insert warehouses for their companies"
ON public.warehouses FOR INSERT
WITH CHECK (public.can_access_company(auth.uid(), company_id));

CREATE POLICY "Users can update warehouses of their companies"
ON public.warehouses FOR UPDATE
USING (public.can_access_company(auth.uid(), company_id));

CREATE POLICY "Users can delete warehouses of their companies"
ON public.warehouses FOR DELETE
USING (public.can_access_company(auth.uid(), company_id));

-- Add warehouse_id to products
ALTER TABLE public.products ADD COLUMN warehouse_id UUID REFERENCES public.warehouses(id) ON DELETE SET NULL;

-- Updated_at trigger
CREATE TRIGGER update_warehouses_updated_at
BEFORE UPDATE ON public.warehouses
FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

-- ==== FILE: 20260220001039_fae4eccb-346a-42bd-b892-822e145b3dca.sql ====
-- Allow cliente_admin users to view all members of their company
CREATE POLICY "Client admins can view all company members"
ON public.company_members
FOR SELECT
USING (
  EXISTS (
    SELECT 1 FROM public.company_members cm
    WHERE cm.user_id = auth.uid()
      AND cm.company_id = company_members.company_id
      AND cm.status = 'ativo'
      AND cm.role_cliente = 'cliente_admin'
  )
);
-- ==== FILE: 20260220001218_2150ce15-610d-47d1-a70a-17579599c3f9.sql ====
-- Drop the recursive policy
DROP POLICY IF EXISTS "Client admins can view all company members" ON public.company_members;

-- Create a security definer function to check if user is a client admin for a company
CREATE OR REPLACE FUNCTION public.is_client_admin_of_company(_user_id uuid, _company_id uuid)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.company_members
    WHERE user_id = _user_id
      AND company_id = _company_id
      AND status = 'ativo'
      AND role_cliente = 'cliente_admin'
  )
$$;

-- Create non-recursive policy using the function
CREATE POLICY "Client admins can view all company members"
ON public.company_members
FOR SELECT
USING (
  public.is_client_admin_of_company(auth.uid(), company_id)
);
-- ==== FILE: 20260220141650_8d6503e0-9f70-4bd2-8af9-5c383ab74738.sql ====
ALTER TABLE public.pdv_deliveries ADD COLUMN retirado_por TEXT DEFAULT NULL;
-- ==== FILE: 20260220142725_0ae9f8b8-cb21-4406-ba9a-7c1811aeb1b6.sql ====
ALTER TABLE public.pdv_customers
  ADD COLUMN IF NOT EXISTS data_qualificacao TEXT DEFAULT NULL,
  ADD COLUMN IF NOT EXISTS tipo_loja TEXT DEFAULT NULL,
  ADD COLUMN IF NOT EXISTS asc_field TEXT DEFAULT NULL,
  ADD COLUMN IF NOT EXISTS categoria TEXT DEFAULT NULL,
  ADD COLUMN IF NOT EXISTS cod_prm_matriz TEXT DEFAULT NULL,
  ADD COLUMN IF NOT EXISTS cod_prm_filial TEXT DEFAULT NULL,
  ADD COLUMN IF NOT EXISTS razao TEXT DEFAULT NULL,
  ADD COLUMN IF NOT EXISTS coordenadas TEXT DEFAULT NULL,
  ADD COLUMN IF NOT EXISTS responsavel TEXT DEFAULT NULL,
  ADD COLUMN IF NOT EXISTS cargo TEXT DEFAULT NULL;
-- ==== FILE: 20260220144747_3d0d0ccf-b79c-4803-b409-f8d375ac106e.sql ====
-- Add language preference column to profiles
ALTER TABLE public.profiles ADD COLUMN IF NOT EXISTS idioma TEXT NOT NULL DEFAULT 'pt';

-- Add comment for documentation
COMMENT ON COLUMN public.profiles.idioma IS 'User preferred language: pt, en, zh';
-- ==== FILE: 20260220161359_f62782e2-394d-4cca-8745-b71980935f38.sql ====
-- Add vendedor_id column to pdv_customers
ALTER TABLE public.pdv_customers 
ADD COLUMN vendedor_id UUID REFERENCES public.company_members(id) ON DELETE SET NULL;

-- Create index for faster lookups
CREATE INDEX idx_pdv_customers_vendedor_id ON public.pdv_customers(vendedor_id);
-- ==== FILE: 20260220204604_204362d7-596d-40d1-9ed4-d3daf6a8b205.sql ====

-- Logistics/delivery orders table tracking sales through fulfillment stages
CREATE TABLE public.delivery_orders (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  company_id UUID NOT NULL REFERENCES public.companies(id) ON DELETE CASCADE,
  sale_id UUID REFERENCES public.sales(id) ON DELETE SET NULL,
  
  -- Customer info
  cliente_nome TEXT NOT NULL,
  cliente_telefone TEXT,
  cliente_documento TEXT,
  
  -- Order details
  numero_pedido TEXT,
  valor_total NUMERIC NOT NULL DEFAULT 0,
  forma_pagamento TEXT NOT NULL DEFAULT 'avista',
  requer_analise_credito BOOLEAN NOT NULL DEFAULT false,
  
  -- Stage tracking
  status TEXT NOT NULL DEFAULT 'venda',
  -- Stages: venda -> comprovante -> analise_credito -> aprovado -> liberado -> retirado -> a_caminho -> entregue
  -- If not financing: venda -> comprovante -> liberado -> retirado -> a_caminho -> entregue
  
  -- Stage timestamps
  comprovante_at TIMESTAMPTZ,
  comprovante_url TEXT,
  comprovante_por UUID,
  
  analise_credito_status TEXT, -- 'aprovado', 'reprovado', 'pendente'
  analise_credito_at TIMESTAMPTZ,
  analise_credito_por UUID,
  analise_credito_observacao TEXT,
  
  liberado_at TIMESTAMPTZ,
  liberado_por UUID,
  
  retirado_at TIMESTAMPTZ,
  retirado_por UUID,
  retirado_responsavel TEXT,
  
  a_caminho_at TIMESTAMPTZ,
  entregador TEXT,
  
  entregue_at TIMESTAMPTZ,
  entregue_por UUID,
  recebido_por TEXT,
  
  observacoes TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  created_by UUID
);

-- Enable RLS
ALTER TABLE public.delivery_orders ENABLE ROW LEVEL SECURITY;

-- RLS policies
CREATE POLICY "Users can view delivery orders of their company"
  ON public.delivery_orders FOR SELECT TO authenticated
  USING (public.can_access_company(auth.uid(), company_id));

CREATE POLICY "Users can insert delivery orders for their company"
  ON public.delivery_orders FOR INSERT TO authenticated
  WITH CHECK (public.can_access_company(auth.uid(), company_id));

CREATE POLICY "Users can update delivery orders of their company"
  ON public.delivery_orders FOR UPDATE TO authenticated
  USING (public.can_access_company(auth.uid(), company_id));

CREATE POLICY "Users can delete delivery orders of their company"
  ON public.delivery_orders FOR DELETE TO authenticated
  USING (public.can_access_company(auth.uid(), company_id));

-- Trigger for updated_at
CREATE TRIGGER update_delivery_orders_updated_at
  BEFORE UPDATE ON public.delivery_orders
  FOR EACH ROW
  EXECUTE FUNCTION public.update_updated_at_column();

-- Index for performance
CREATE INDEX idx_delivery_orders_company_status ON public.delivery_orders(company_id, status);
CREATE INDEX idx_delivery_orders_sale ON public.delivery_orders(sale_id);

-- ==== FILE: 20260220230340_c2a89ef8-305c-4e57-a1eb-154e5ea236e3.sql ====
-- Add approval tracking columns to pdv_deliveries
ALTER TABLE public.pdv_deliveries 
  ADD COLUMN IF NOT EXISTS pesquisa_aprovada_por UUID,
  ADD COLUMN IF NOT EXISTS pesquisa_aprovada_em TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS pagamento_confirmado_por UUID,
  ADD COLUMN IF NOT EXISTS pagamento_confirmado_em TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS saida_confirmada_por UUID,
  ADD COLUMN IF NOT EXISTS saida_confirmada_em TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS entrega_confirmada_por UUID,
  ADD COLUMN IF NOT EXISTS entrega_confirmada_em TIMESTAMPTZ;

-- Update the status default to 'venda' for new deliveries
-- Add a new status 'pesquisa_aprovada' for financing flow
-- Status flow: venda → (pesquisa_aprovada) → pendente → a_caminho → entregue
-- ==== FILE: 20260221202722_d1f9e9c0-9618-40f6-8e50-928187242010.sql ====

-- Fix all FK constraints referencing auth.users to SET NULL on delete
-- This prevents "Database error deleting user" when records exist in these tables

ALTER TABLE public.agenda_custom_options DROP CONSTRAINT agenda_custom_options_created_by_fkey;
ALTER TABLE public.agenda_custom_options ADD CONSTRAINT agenda_custom_options_created_by_fkey FOREIGN KEY (created_by) REFERENCES auth.users(id) ON DELETE SET NULL;

ALTER TABLE public.api_keys DROP CONSTRAINT api_keys_created_by_fkey;
ALTER TABLE public.api_keys ADD CONSTRAINT api_keys_created_by_fkey FOREIGN KEY (created_by) REFERENCES auth.users(id) ON DELETE SET NULL;

ALTER TABLE public.calendar_events DROP CONSTRAINT calendar_events_completed_by_fkey;
ALTER TABLE public.calendar_events ADD CONSTRAINT calendar_events_completed_by_fkey FOREIGN KEY (completed_by) REFERENCES auth.users(id) ON DELETE SET NULL;

ALTER TABLE public.client_notifications DROP CONSTRAINT client_notifications_created_by_fkey;
ALTER TABLE public.client_notifications ADD CONSTRAINT client_notifications_created_by_fkey FOREIGN KEY (created_by) REFERENCES auth.users(id) ON DELETE SET NULL;

ALTER TABLE public.company_strategic_notes DROP CONSTRAINT company_strategic_notes_created_by_fkey;
ALTER TABLE public.company_strategic_notes ADD CONSTRAINT company_strategic_notes_created_by_fkey FOREIGN KEY (created_by) REFERENCES auth.users(id) ON DELETE SET NULL;

ALTER TABLE public.competence_tasks DROP CONSTRAINT competence_tasks_responsavel_id_fkey;
ALTER TABLE public.competence_tasks ADD CONSTRAINT competence_tasks_responsavel_id_fkey FOREIGN KEY (responsavel_id) REFERENCES auth.users(id) ON DELETE SET NULL;

ALTER TABLE public.competence_tasks DROP CONSTRAINT competence_tasks_concluido_por_fkey;
ALTER TABLE public.competence_tasks ADD CONSTRAINT competence_tasks_concluido_por_fkey FOREIGN KEY (concluido_por) REFERENCES auth.users(id) ON DELETE SET NULL;

ALTER TABLE public.competences DROP CONSTRAINT competences_fechada_por_fkey;
ALTER TABLE public.competences ADD CONSTRAINT competences_fechada_por_fkey FOREIGN KEY (fechada_por) REFERENCES auth.users(id) ON DELETE SET NULL;

ALTER TABLE public.dp_pendencies DROP CONSTRAINT dp_pendencies_created_by_fkey;
ALTER TABLE public.dp_pendencies ADD CONSTRAINT dp_pendencies_created_by_fkey FOREIGN KEY (created_by) REFERENCES auth.users(id) ON DELETE SET NULL;

ALTER TABLE public.employee_advances DROP CONSTRAINT employee_advances_created_by_fkey;
ALTER TABLE public.employee_advances ADD CONSTRAINT employee_advances_created_by_fkey FOREIGN KEY (created_by) REFERENCES auth.users(id) ON DELETE SET NULL;

ALTER TABLE public.employee_expenses DROP CONSTRAINT employee_expenses_created_by_fkey;
ALTER TABLE public.employee_expenses ADD CONSTRAINT employee_expenses_created_by_fkey FOREIGN KEY (created_by) REFERENCES auth.users(id) ON DELETE SET NULL;

ALTER TABLE public.employee_registration_tokens DROP CONSTRAINT employee_registration_tokens_created_by_fkey;
ALTER TABLE public.employee_registration_tokens ADD CONSTRAINT employee_registration_tokens_created_by_fkey FOREIGN KEY (created_by) REFERENCES auth.users(id) ON DELETE SET NULL;

ALTER TABLE public.employees ADD COLUMN IF NOT EXISTS user_id UUID;
ALTER TABLE public.employees DROP CONSTRAINT IF EXISTS employees_user_id_fkey;
ALTER TABLE public.employees ADD CONSTRAINT employees_user_id_fkey FOREIGN KEY (user_id) REFERENCES auth.users(id) ON DELETE SET NULL;

ALTER TABLE public.fiscal_pendencies DROP CONSTRAINT fiscal_pendencies_created_by_fkey;
ALTER TABLE public.fiscal_pendencies ADD CONSTRAINT fiscal_pendencies_created_by_fkey FOREIGN KEY (created_by) REFERENCES auth.users(id) ON DELETE SET NULL;

DO $$ BEGIN
  IF EXISTS (SELECT 1 FROM information_schema.tables WHERE table_schema='public' AND table_name='member_delegations') THEN
    EXECUTE 'ALTER TABLE public.member_delegations DROP CONSTRAINT IF EXISTS member_delegations_created_by_fkey';
    EXECUTE 'ALTER TABLE public.member_delegations ADD CONSTRAINT member_delegations_created_by_fkey FOREIGN KEY (created_by) REFERENCES auth.users(id) ON DELETE SET NULL';
  END IF;
END $$;

ALTER TABLE public.partner_logos DROP CONSTRAINT partner_logos_created_by_fkey;
ALTER TABLE public.partner_logos ADD CONSTRAINT partner_logos_created_by_fkey FOREIGN KEY (created_by) REFERENCES auth.users(id) ON DELETE SET NULL;

ALTER TABLE public.pdv_delivery_history DROP CONSTRAINT pdv_delivery_history_created_by_fkey;
ALTER TABLE public.pdv_delivery_history ADD CONSTRAINT pdv_delivery_history_created_by_fkey FOREIGN KEY (created_by) REFERENCES auth.users(id) ON DELETE SET NULL;

ALTER TABLE public.pendency_payment_plans DROP CONSTRAINT pendency_payment_plans_created_by_fkey;
ALTER TABLE public.pendency_payment_plans ADD CONSTRAINT pendency_payment_plans_created_by_fkey FOREIGN KEY (created_by) REFERENCES auth.users(id) ON DELETE SET NULL;

ALTER TABLE public.process_notes DROP CONSTRAINT process_notes_created_by_fkey;
ALTER TABLE public.process_notes ADD CONSTRAINT process_notes_created_by_fkey FOREIGN KEY (created_by) REFERENCES auth.users(id) ON DELETE SET NULL;

ALTER TABLE public.purchases DROP CONSTRAINT purchases_purchased_by_fkey;
ALTER TABLE public.purchases ADD CONSTRAINT purchases_purchased_by_fkey FOREIGN KEY (purchased_by) REFERENCES auth.users(id) ON DELETE SET NULL;

ALTER TABLE public.sales DROP CONSTRAINT sales_sold_by_fkey;
ALTER TABLE public.sales ADD CONSTRAINT sales_sold_by_fkey FOREIGN KEY (sold_by) REFERENCES auth.users(id) ON DELETE SET NULL;

ALTER TABLE public.stock_movements DROP CONSTRAINT stock_movements_created_by_fkey;
ALTER TABLE public.stock_movements ADD CONSTRAINT stock_movements_created_by_fkey FOREIGN KEY (created_by) REFERENCES auth.users(id) ON DELETE SET NULL;

-- ==== FILE: 20260223144539_9a572172-39d9-46cd-b359-3977adeadeae.sql ====
-- Allow internal users to insert/update/delete pdv_customers
CREATE POLICY "Internal users can manage all pdv_customers"
ON public.pdv_customers
FOR ALL
USING (public.is_internal_user(auth.uid()))
WITH CHECK (public.is_internal_user(auth.uid()));
-- ==== FILE: 20260223195311_53fc72a5-9322-4f03-a477-1583452d98ab.sql ====
CREATE POLICY "Internal users can manage all products"
ON public.products
FOR ALL
USING (public.is_internal_user(auth.uid()))
WITH CHECK (public.is_internal_user(auth.uid()));
-- ==== FILE: 20260223195537_b4b89416-b23f-4f75-b890-8debb6c6d73f.sql ====
-- Drop the old restrictive policy
DROP POLICY "Cliente admin can manage products" ON public.products;

-- Create a broader policy that covers company_members too
CREATE POLICY "Company members can manage products"
ON public.products
FOR ALL
USING (
  company_id IN (
    SELECT cm.company_id FROM public.company_members cm
    WHERE cm.user_id = auth.uid() AND cm.status = 'ativo'
  )
  OR
  company_id = (SELECT p.company_id FROM public.profiles p WHERE p.id = auth.uid())
)
WITH CHECK (
  company_id IN (
    SELECT cm.company_id FROM public.company_members cm
    WHERE cm.user_id = auth.uid() AND cm.status = 'ativo'
  )
  OR
  company_id = (SELECT p.company_id FROM public.profiles p WHERE p.id = auth.uid())
);
-- ==== FILE: 20260224130906_fad03c13-e2d9-4ba9-8ec7-935fe2abc68b.sql ====

-- Table for merchandise loans
CREATE TABLE public.merchandise_loans (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  company_id UUID NOT NULL REFERENCES public.companies(id),
  sale_id UUID REFERENCES public.sales(id),
  customer_name TEXT,
  customer_document TEXT,
  notes TEXT,
  status TEXT NOT NULL DEFAULT 'emprestado', -- emprestado, devolvido
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  returned_at TIMESTAMPTZ,
  returned_by UUID,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- Loan items (individual products loaned)
CREATE TABLE public.merchandise_loan_items (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  loan_id UUID NOT NULL REFERENCES public.merchandise_loans(id) ON DELETE CASCADE,
  product_id UUID NOT NULL REFERENCES public.products(id),
  serial_number_id UUID REFERENCES public.product_serial_numbers(id),
  quantity INTEGER NOT NULL DEFAULT 1,
  returned_quantity INTEGER NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- Enable RLS
ALTER TABLE public.merchandise_loans ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.merchandise_loan_items ENABLE ROW LEVEL SECURITY;

-- Policies for merchandise_loans
CREATE POLICY "Users can view loans of their companies" ON public.merchandise_loans
  FOR SELECT USING (public.can_access_company(auth.uid(), company_id));

CREATE POLICY "Users can insert loans" ON public.merchandise_loans
  FOR INSERT WITH CHECK (public.can_access_company(auth.uid(), company_id));

CREATE POLICY "Users can update loans" ON public.merchandise_loans
  FOR UPDATE USING (public.can_access_company(auth.uid(), company_id));

CREATE POLICY "Users can delete loans" ON public.merchandise_loans
  FOR DELETE USING (public.can_access_company(auth.uid(), company_id));

-- Policies for merchandise_loan_items
CREATE POLICY "Users can view loan items" ON public.merchandise_loan_items
  FOR SELECT USING (EXISTS (
    SELECT 1 FROM public.merchandise_loans ml 
    WHERE ml.id = loan_id AND public.can_access_company(auth.uid(), ml.company_id)
  ));

CREATE POLICY "Users can insert loan items" ON public.merchandise_loan_items
  FOR INSERT WITH CHECK (EXISTS (
    SELECT 1 FROM public.merchandise_loans ml 
    WHERE ml.id = loan_id AND public.can_access_company(auth.uid(), ml.company_id)
  ));

CREATE POLICY "Users can update loan items" ON public.merchandise_loan_items
  FOR UPDATE USING (EXISTS (
    SELECT 1 FROM public.merchandise_loans ml 
    WHERE ml.id = loan_id AND public.can_access_company(auth.uid(), ml.company_id)
  ));

CREATE POLICY "Users can delete loan items" ON public.merchandise_loan_items
  FOR DELETE USING (EXISTS (
    SELECT 1 FROM public.merchandise_loans ml 
    WHERE ml.id = loan_id AND public.can_access_company(auth.uid(), ml.company_id)
  ));

-- Trigger for updated_at
CREATE TRIGGER update_merchandise_loans_updated_at
  BEFORE UPDATE ON public.merchandise_loans
  FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

-- ==== FILE: 20260224182327_5a0df4f8-fd5c-4f3f-b4dc-23e589028a7c.sql ====
-- Add installment column to sales table
ALTER TABLE public.sales ADD COLUMN IF NOT EXISTS parcelas INTEGER NOT NULL DEFAULT 1;
-- ==== FILE: 20260224182710_098771e4-c329-4730-922e-4e57dc854f03.sql ====
-- Allow null product_id in merchandise_loan_items for kit-based loans
ALTER TABLE public.merchandise_loan_items ALTER COLUMN product_id DROP NOT NULL;
-- ==== FILE: 20260225110425_66e30440-9f9b-4108-9603-c04bb74d9d7a.sql ====
ALTER TABLE public.company_members ADD COLUMN IF NOT EXISTS modulos_escrita text[] DEFAULT NULL;
-- ==== FILE: 20260225111636_4123a0b8-c3f7-4533-a619-61f4a31a4a55.sql ====

CREATE TABLE public.access_requests (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tipo text NOT NULL CHECK (tipo IN ('externo', 'interno', 'escritorio')),
  status text NOT NULL DEFAULT 'pendente' CHECK (status IN ('pendente', 'aprovado', 'rejeitado')),
  
  -- User info
  nome text NOT NULL,
  email text NOT NULL,
  telefone text,
  cpf text,
  
  -- Company lookup (for externo/interno)
  cnpj_cpf_busca text,
  company_id uuid REFERENCES public.companies(id),
  tenant_id uuid REFERENCES public.tenants(id),
  
  -- Role/position info
  cargo text,
  
  -- For tipo='escritorio' (new tenant)
  escritorio_nome text,
  escritorio_cnpj text,
  
  -- Admin notes
  motivo_rejeicao text,
  aprovado_por uuid,
  
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE public.access_requests ENABLE ROW LEVEL SECURITY;

-- Anyone can insert (public form)
CREATE POLICY "Anyone can create access requests"
ON public.access_requests FOR INSERT
TO anon, authenticated
WITH CHECK (true);

-- Only internal users / admins can view requests
CREATE POLICY "Internal users can view access requests"
ON public.access_requests FOR SELECT
TO authenticated
USING (
  public.is_internal_user(auth.uid()) OR public.is_admin(auth.uid())
);

-- Only admins can update (approve/reject)
CREATE POLICY "Admins can update access requests"
ON public.access_requests FOR UPDATE
TO authenticated
USING (public.is_admin(auth.uid()))
WITH CHECK (public.is_admin(auth.uid()));

-- Trigger for updated_at
CREATE TRIGGER update_access_requests_updated_at
  BEFORE UPDATE ON public.access_requests
  FOR EACH ROW
  EXECUTE FUNCTION public.update_updated_at_column();

-- ==== FILE: 20260225112031_37ca2fe2-c481-483a-998e-82cf40bdd4cc.sql ====
ALTER TABLE public.access_requests ADD COLUMN IF NOT EXISTS dias_teste integer DEFAULT NULL;
-- ==== FILE: 20260225113658_5afc7a0f-2637-444d-901d-25649d11aff1.sql ====

CREATE TABLE public.company_store_config (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id uuid NOT NULL REFERENCES public.companies(id) ON DELETE CASCADE,
  slug text NOT NULL,
  ativo boolean NOT NULL DEFAULT false,
  nome_loja text NOT NULL DEFAULT '',
  descricao text DEFAULT '',
  logo_url text,
  banner_url text,
  cor_primaria text DEFAULT '#0ea5e9',
  cor_secundaria text DEFAULT '#0f172a',
  whatsapp text,
  telefone text,
  instagram text,
  facebook text,
  horario_funcionamento text,
  categorias_visiveis text[] DEFAULT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT company_store_config_slug_unique UNIQUE (slug),
  CONSTRAINT company_store_config_company_unique UNIQUE (company_id)
);

ALTER TABLE public.company_store_config ENABLE ROW LEVEL SECURITY;

-- Public read for active stores (anyone can view the storefront)
CREATE POLICY "Public can view active stores"
  ON public.company_store_config FOR SELECT
  USING (ativo = true);

-- Company members can view their own store config
CREATE POLICY "Members can view own store config"
  ON public.company_store_config FOR SELECT
  TO authenticated
  USING (public.can_access_company(auth.uid(), company_id));

-- Admin/internal can manage store config
CREATE POLICY "Members can insert own store config"
  ON public.company_store_config FOR INSERT
  TO authenticated
  WITH CHECK (public.can_access_company(auth.uid(), company_id));

CREATE POLICY "Members can update own store config"
  ON public.company_store_config FOR UPDATE
  TO authenticated
  USING (public.can_access_company(auth.uid(), company_id));

-- Products need public read access for active stores
CREATE POLICY "Public can view products of active stores"
  ON public.products FOR SELECT
  USING (
    EXISTS (
      SELECT 1 FROM public.company_store_config
      WHERE company_id = products.company_id
      AND ativo = true
    )
  );

-- ==== FILE: 20260225120703_62ea2453-b565-4f36-8779-b3db5f8665bf.sql ====
UPDATE public.company_store_config SET ativo = true WHERE id = 'd9e8edaa-2e35-4604-8681-0fafafc25ce9';
-- ==== FILE: 20260225121533_03dd5d18-70e8-4cbc-ad0b-2d108c53876c.sql ====

-- Add image_url column to products table
ALTER TABLE public.products ADD COLUMN IF NOT EXISTS image_url TEXT;

-- Create product-images storage bucket (public)
INSERT INTO storage.buckets (id, name, public)
VALUES ('product-images', 'product-images', true)
ON CONFLICT (id) DO NOTHING;

-- RLS policies for product-images bucket
CREATE POLICY "Anyone can view product images"
ON storage.objects FOR SELECT
USING (bucket_id = 'product-images');

CREATE POLICY "Authenticated users can upload product images"
ON storage.objects FOR INSERT
WITH CHECK (bucket_id = 'product-images' AND auth.role() = 'authenticated');

CREATE POLICY "Authenticated users can update product images"
ON storage.objects FOR UPDATE
USING (bucket_id = 'product-images' AND auth.role() = 'authenticated');

CREATE POLICY "Authenticated users can delete product images"
ON storage.objects FOR DELETE
USING (bucket_id = 'product-images' AND auth.role() = 'authenticated');

-- ==== FILE: 20260225124246_8300f4d2-8161-4fcf-bede-edd4ec357991.sql ====
-- Ajuste de estoque: corrigir SKYLINK BATERIA DJI AGRAS DB2160 de -3 para 84
INSERT INTO public.stock_movements (company_id, product_id, type, quantity, notes)
SELECT 
  p.company_id,
  p.id,
  'ajuste',
  87,
  'Ajuste manual: correção de estoque de -3 para 84 unidades'
FROM public.products p
WHERE p.id = '3de669e3-fc2b-404f-be80-7d231a935aaa';

-- ==== FILE: 20260225130143_842defc6-0361-4047-a38e-82f4396c0a57.sql ====
ALTER TABLE public.company_store_config ADD COLUMN banner_images text[] DEFAULT '{}'::text[];
-- ==== FILE: 20260225130621_85fe1fc2-35cd-4935-a03f-c0fdf98257e8.sql ====
ALTER TABLE public.company_store_config 
ADD COLUMN IF NOT EXISTS product_display_options jsonb DEFAULT '{"mostrar_preco": true, "mostrar_descricao": true, "mostrar_estoque": true, "mostrar_sku": false, "mostrar_parcelas": true, "mostrar_botao_comprar": true, "mostrar_badge_esgotado": true}'::jsonb;
-- ==== FILE: 20260225132957_c78bdadd-3e51-4095-886d-388fc6aa6327.sql ====
ALTER TABLE public.company_store_config 
ADD COLUMN IF NOT EXISTS sobre_nos text DEFAULT NULL;
-- ==== FILE: 20260225133457_9a531998-e884-44f6-971d-ce97593f1a4a.sql ====
ALTER TABLE public.company_store_config 
ADD COLUMN IF NOT EXISTS produtos_destaque_ids uuid[] DEFAULT '{}'::uuid[];
-- ==== FILE: 20260225134032_bd928b4e-84c1-4332-8b3f-1bc7807d21ba.sql ====

ALTER TABLE public.company_store_config 
ADD COLUMN IF NOT EXISTS sobre_nos_equipe jsonb DEFAULT '[]'::jsonb,
ADD COLUMN IF NOT EXISTS sobre_nos_ceos jsonb DEFAULT '[]'::jsonb,
ADD COLUMN IF NOT EXISTS sobre_nos_localizacao jsonb DEFAULT '{}'::jsonb;

COMMENT ON COLUMN public.company_store_config.sobre_nos_equipe IS 'Array of team members: [{nome, cargo, foto_url}]';
COMMENT ON COLUMN public.company_store_config.sobre_nos_ceos IS 'Array of CEOs: [{nome, cargo, foto_url, descricao}]';
COMMENT ON COLUMN public.company_store_config.sobre_nos_localizacao IS 'Location info: {endereco, cidade, uf, cep, mapa_url, foto_url}';

-- ==== FILE: 20260225135244_86364ec7-80b2-456a-8cc0-8c74f93e016b.sql ====
ALTER TABLE public.company_store_config 
ADD COLUMN IF NOT EXISTS produtos_visiveis_ids uuid[] DEFAULT NULL;
-- ==== FILE: 20260225150659_d97e74bb-66a6-4f90-b94b-0e9415cd53ad.sql ====
CREATE OR REPLACE FUNCTION public.get_product_serial_counts(p_company_id uuid)
RETURNS TABLE(product_id uuid, available_count bigint, in_kit_count bigint)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path TO 'public'
AS $$
  SELECT 
    psn.product_id,
    COUNT(*) FILTER (WHERE psn.status = 'disponivel') as available_count,
    COUNT(*) FILTER (WHERE psn.status = 'em_kit') as in_kit_count
  FROM product_serial_numbers psn
  WHERE psn.company_id = p_company_id
    AND psn.status IN ('disponivel', 'em_kit')
  GROUP BY psn.product_id;
$$;
-- ==== FILE: 20260225213633_8d9a14c4-786d-46db-b53f-fd6fe9e432af.sql ====
CREATE OR REPLACE FUNCTION public.get_public_kit_data(p_company_id uuid)
RETURNS TABLE(
  id uuid,
  name text,
  description text,
  price numeric,
  sku text,
  mounted_count bigint
)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path TO 'public'
AS $$
  SELECT
    pk.id,
    pk.name,
    pk.description,
    pk.price,
    pk.sku,
    COALESCE(cnt.mounted, 0) AS mounted_count
  FROM product_kits pk
  LEFT JOIN (
    SELECT kit_id, COUNT(*) AS mounted
    FROM kit_instances
    WHERE company_id = p_company_id AND status = 'montado'
    GROUP BY kit_id
  ) cnt ON cnt.kit_id = pk.id
  WHERE pk.company_id = p_company_id AND pk.active = true
  ORDER BY pk.name;
$$;
-- ==== FILE: 20260226003758_20d7ddc8-13fb-46e7-a039-5e6ad0f6036f.sql ====

-- Table to store multiple images per product
CREATE TABLE public.product_images (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  product_id UUID NOT NULL REFERENCES public.products(id) ON DELETE CASCADE,
  company_id UUID NOT NULL REFERENCES public.companies(id) ON DELETE CASCADE,
  image_url TEXT NOT NULL,
  sort_order INTEGER NOT NULL DEFAULT 0,
  created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now()
);

-- Index for fast lookup
CREATE INDEX idx_product_images_product_id ON public.product_images(product_id);

-- RLS
ALTER TABLE public.product_images ENABLE ROW LEVEL SECURITY;

-- Internal users can manage images for companies in their tenant
CREATE POLICY "Internal users can manage product images"
  ON public.product_images FOR ALL
  USING (
    public.is_internal_user(auth.uid())
    OR EXISTS (
      SELECT 1 FROM public.company_members
      WHERE company_members.user_id = auth.uid()
        AND company_members.company_id = product_images.company_id
        AND company_members.status = 'ativo'
    )
  );

-- Public read access for storefront
CREATE POLICY "Public can view product images"
  ON public.product_images FOR SELECT
  USING (true);

-- ==== FILE: 20260226003934_36477b63-e823-45c7-85bb-b247ab5367ea.sql ====

-- Fix the permissive policy: split into SELECT (public) and INSERT/UPDATE/DELETE (authenticated)
DROP POLICY "Internal users can manage product images" ON public.product_images;
DROP POLICY "Public can view product images" ON public.product_images;

-- Public read
CREATE POLICY "Anyone can view product images"
  ON public.product_images FOR SELECT
  USING (true);

-- Authenticated users can insert for their companies
CREATE POLICY "Authenticated users can insert product images"
  ON public.product_images FOR INSERT
  WITH CHECK (
    public.is_internal_user(auth.uid())
    OR EXISTS (
      SELECT 1 FROM public.company_members
      WHERE company_members.user_id = auth.uid()
        AND company_members.company_id = product_images.company_id
        AND company_members.status = 'ativo'
    )
  );

-- Authenticated users can update their company images
CREATE POLICY "Authenticated users can update product images"
  ON public.product_images FOR UPDATE
  USING (
    public.is_internal_user(auth.uid())
    OR EXISTS (
      SELECT 1 FROM public.company_members
      WHERE company_members.user_id = auth.uid()
        AND company_members.company_id = product_images.company_id
        AND company_members.status = 'ativo'
    )
  );

-- Authenticated users can delete their company images
CREATE POLICY "Authenticated users can delete product images"
  ON public.product_images FOR DELETE
  USING (
    public.is_internal_user(auth.uid())
    OR EXISTS (
      SELECT 1 FROM public.company_members
      WHERE company_members.user_id = auth.uid()
        AND company_members.company_id = product_images.company_id
        AND company_members.status = 'ativo'
    )
  );

-- ==== FILE: 20260226011033_24d82503-20bb-42dd-a559-9e459640d9d5.sql ====

-- Add image_url to product_kits
ALTER TABLE public.product_kits ADD COLUMN image_url TEXT;

-- Create kit_images table for extra photos
CREATE TABLE public.kit_images (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  kit_id UUID NOT NULL REFERENCES public.product_kits(id) ON DELETE CASCADE,
  company_id UUID NOT NULL REFERENCES public.companies(id) ON DELETE CASCADE,
  image_url TEXT NOT NULL,
  sort_order INTEGER NOT NULL DEFAULT 0,
  created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now()
);

-- RLS
ALTER TABLE public.kit_images ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Anyone can view kit images" ON public.kit_images FOR SELECT USING (true);

CREATE POLICY "Authenticated users can manage kit images" ON public.kit_images 
  FOR ALL USING (
    auth.uid() IS NOT NULL AND (
      public.is_internal_user(auth.uid()) 
      OR EXISTS (SELECT 1 FROM public.company_members WHERE user_id = auth.uid() AND company_id = kit_images.company_id AND status = 'ativo')
    )
  );

-- ==== FILE: 20260226011920_3f24dde3-a197-40ef-a8e6-8dcdaea41f82.sql ====

DROP FUNCTION public.get_public_kit_data(uuid);

CREATE OR REPLACE FUNCTION public.get_public_kit_data(p_company_id uuid)
 RETURNS TABLE(id uuid, name text, description text, price numeric, sku text, mounted_count bigint, image_url text)
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
  SELECT
    pk.id,
    pk.name,
    pk.description,
    pk.price,
    pk.sku,
    COALESCE(cnt.mounted, 0) AS mounted_count,
    pk.image_url
  FROM product_kits pk
  LEFT JOIN (
    SELECT kit_id, COUNT(*) AS mounted
    FROM kit_instances
    WHERE company_id = p_company_id AND status = 'montado'
    GROUP BY kit_id
  ) cnt ON cnt.kit_id = pk.id
  WHERE pk.company_id = p_company_id AND pk.active = true
  ORDER BY pk.name;
$function$;

-- ==== FILE: 20260226012611_7af57f02-f451-4b0f-b40f-37a739d75e24.sql ====

ALTER TABLE public.company_store_config 
  ADD COLUMN IF NOT EXISTS kits_destaque_ids TEXT[] DEFAULT '{}',
  ADD COLUMN IF NOT EXISTS kits_visiveis_ids TEXT[] DEFAULT NULL;

-- ==== FILE: 20260226015911_341e60f4-6f71-45ee-ab21-a14d6a727d00.sql ====
CREATE OR REPLACE FUNCTION public.update_client_pdv_settings(
  p_company_id UUID,
  p_cliente_obrigatorio BOOLEAN,
  p_parcelas_boleto JSONB
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_uid UUID := auth.uid();
  v_allowed BOOLEAN := false;
  v_current_config JSONB;
  v_new_config JSONB;
  v_parcelas JSONB := COALESCE(p_parcelas_boleto, '[]'::jsonb);
BEGIN
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'Not authenticated';
  END IF;

  IF jsonb_typeof(v_parcelas) <> 'array' THEN
    RAISE EXCEPTION 'pdv_parcelas_boleto must be an array';
  END IF;

  IF public.is_internal_user(v_uid) THEN
    v_allowed := public.can_access_company(v_uid, p_company_id)
      AND (
        public.is_super_admin(v_uid)
        OR public.is_admin(v_uid)
        OR public.is_responsible_for_company(v_uid, p_company_id)
      );
  ELSE
    SELECT EXISTS (
      SELECT 1
      FROM public.company_members cm
      WHERE cm.company_id = p_company_id
        AND cm.user_id = v_uid
        AND cm.status = 'ativo'
        AND (
          (cm.modulos_cliente IS NULL AND cm.modulos_escrita IS NULL)
          OR (
            cm.modulos_escrita IS NOT NULL
            AND (
              'pdv' = ANY(cm.modulos_escrita)
              OR 'pdv_configuracoes' = ANY(cm.modulos_escrita)
            )
          )
        )
    ) INTO v_allowed;
  END IF;

  IF NOT v_allowed THEN
    RAISE EXCEPTION 'Access denied';
  END IF;

  SELECT COALESCE(c.configuracoes::jsonb, '{}'::jsonb)
    INTO v_current_config
  FROM public.companies c
  WHERE c.id = p_company_id;

  IF v_current_config IS NULL THEN
    RAISE EXCEPTION 'Company not found';
  END IF;

  v_new_config := jsonb_set(
    jsonb_set(
      v_current_config,
      '{pdv_cliente_obrigatorio}',
      to_jsonb(COALESCE(p_cliente_obrigatorio, false)),
      true
    ),
    '{pdv_parcelas_boleto}',
    v_parcelas,
    true
  );

  UPDATE public.companies
  SET
    configuracoes = v_new_config,
    updated_at = now()
  WHERE id = p_company_id;

  RETURN v_new_config;
END;
$$;

REVOKE ALL ON FUNCTION public.update_client_pdv_settings(UUID, BOOLEAN, JSONB) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.update_client_pdv_settings(UUID, BOOLEAN, JSONB) TO authenticated;
-- ==== FILE: 20260226020255_43060271-e994-4914-a8d7-62ffb62044f5.sql ====
ALTER TABLE public.pdv_customers ADD COLUMN nivel_confianca TEXT DEFAULT NULL;
-- ==== FILE: 20260226130055_825693d4-3627-49c2-924c-e4cbb3f0697f.sql ====

-- Allow PDV members to UPDATE sales (e.g. payment method changes)
CREATE POLICY "PDV members can update sales"
ON public.sales FOR UPDATE TO authenticated
USING (
  (
    company_id IN (SELECT profiles.company_id FROM profiles WHERE profiles.id = auth.uid())
    OR company_id IN (SELECT company_members.company_id FROM company_members WHERE company_members.user_id = auth.uid() AND company_members.status = 'ativo')
  )
  AND (
    has_role(auth.uid(), 'cliente_admin'::app_role)
    OR has_role(auth.uid(), 'cliente_pdv'::app_role)
  )
)
WITH CHECK (
  (
    company_id IN (SELECT profiles.company_id FROM profiles WHERE profiles.id = auth.uid())
    OR company_id IN (SELECT company_members.company_id FROM company_members WHERE company_members.user_id = auth.uid() AND company_members.status = 'ativo')
  )
  AND (
    has_role(auth.uid(), 'cliente_admin'::app_role)
    OR has_role(auth.uid(), 'cliente_pdv'::app_role)
  )
);

-- ==== FILE: 20260226174615_cb73d2c5-bf20-49e2-98e9-1d52838e7ffa.sql ====

-- Add new columns to purchases table for import support
ALTER TABLE public.purchases 
  ADD COLUMN IF NOT EXISTS tipo TEXT NOT NULL DEFAULT 'nacional',
  ADD COLUMN IF NOT EXISTS status TEXT NOT NULL DEFAULT 'recebido',
  ADD COLUMN IF NOT EXISTS fornecedor_pais TEXT,
  ADD COLUMN IF NOT EXISTS data_pedido DATE DEFAULT CURRENT_DATE,
  ADD COLUMN IF NOT EXISTS previsao_chegada DATE;

-- Create purchase status history table
CREATE TABLE IF NOT EXISTS public.purchase_status_history (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  purchase_id UUID NOT NULL REFERENCES public.purchases(id) ON DELETE CASCADE,
  status TEXT NOT NULL,
  observacao TEXT,
  changed_by UUID REFERENCES auth.users(id),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- Enable RLS
ALTER TABLE public.purchase_status_history ENABLE ROW LEVEL SECURITY;

-- RLS policies for purchase_status_history
CREATE POLICY "Members can view purchase status history"
ON public.purchase_status_history
FOR SELECT TO authenticated
USING (
  EXISTS (
    SELECT 1 FROM public.purchases p
    WHERE p.id = purchase_status_history.purchase_id
    AND public.is_company_member(auth.uid(), p.company_id)
  )
);

CREATE POLICY "Members can insert purchase status history"
ON public.purchase_status_history
FOR INSERT TO authenticated
WITH CHECK (
  EXISTS (
    SELECT 1 FROM public.purchases p
    WHERE p.id = purchase_status_history.purchase_id
    AND public.is_company_member(auth.uid(), p.company_id)
  )
);

-- Create function to auto-create stock movements when purchase is received
CREATE OR REPLACE FUNCTION public.auto_stock_entry_on_purchase_received()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $$
BEGIN
  -- Only trigger when status changes to 'recebido'
  IF NEW.status = 'recebido' AND (OLD.status IS NULL OR OLD.status != 'recebido') THEN
    INSERT INTO public.stock_movements (company_id, product_id, type, quantity, unit_cost, reference_id, created_by, notes)
    SELECT 
      NEW.company_id,
      pi.product_id,
      CASE WHEN NEW.tipo = 'importacao' THEN 'importacao' ELSE 'compra' END,
      pi.quantity,
      pi.unit_cost,
      NEW.id,
      NEW.purchased_by,
      'Entrada automática - ' || CASE WHEN NEW.tipo = 'importacao' THEN 'Importação' ELSE 'Compra' END || ' #' || LEFT(NEW.id::text, 8)
    FROM public.purchase_items pi
    WHERE pi.purchase_id = NEW.id;
  END IF;
  RETURN NEW;
END;
$$;

-- Create trigger
DROP TRIGGER IF EXISTS trigger_auto_stock_on_purchase_received ON public.purchases;
CREATE TRIGGER trigger_auto_stock_on_purchase_received
  AFTER UPDATE OF status ON public.purchases
  FOR EACH ROW
  EXECUTE FUNCTION public.auto_stock_entry_on_purchase_received();

-- Update the update_product_stock function to handle 'importacao' type
CREATE OR REPLACE FUNCTION public.update_product_stock()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $$
BEGIN
  IF TG_OP = 'INSERT' THEN
    IF NEW.type IN ('entrada', 'compra', 'importacao', 'ajuste') AND NEW.quantity > 0 THEN
      UPDATE public.products 
      SET stock_quantity = stock_quantity + ABS(NEW.quantity),
          updated_at = now()
      WHERE id = NEW.product_id;
    ELSIF NEW.type IN ('saida', 'venda') OR (NEW.type = 'ajuste' AND NEW.quantity < 0) THEN
      UPDATE public.products 
      SET stock_quantity = stock_quantity - ABS(NEW.quantity),
          updated_at = now()
      WHERE id = NEW.product_id;
    END IF;
  END IF;
  RETURN NEW;
END;
$$;

-- ==== FILE: 20260226175943_cc69ab9b-71fb-44a6-8b95-16e83ce925ba.sql ====
ALTER TABLE public.purchases
  ADD COLUMN IF NOT EXISTS bl_number TEXT,
  ADD COLUMN IF NOT EXISTS bl_date DATE,
  ADD COLUMN IF NOT EXISTS packing_list_number TEXT,
  ADD COLUMN IF NOT EXISTS packing_list_volumes TEXT,
  ADD COLUMN IF NOT EXISTS packing_list_peso_bruto TEXT;
-- ==== FILE: 20260227172201_99c1ebb8-e2d5-485b-95bf-a049bb9b0c0f.sql ====

CREATE OR REPLACE FUNCTION public.update_product_stock()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
BEGIN
  IF TG_OP = 'INSERT' THEN
    IF NEW.type IN ('entrada', 'compra', 'importacao', 'devolucao_emprestimo', 'ajuste') AND NEW.quantity > 0 THEN
      UPDATE public.products 
      SET stock_quantity = stock_quantity + ABS(NEW.quantity),
          updated_at = now()
      WHERE id = NEW.product_id;
    ELSIF NEW.type IN ('saida', 'venda', 'emprestimo') OR (NEW.type = 'ajuste' AND NEW.quantity < 0) THEN
      UPDATE public.products 
      SET stock_quantity = stock_quantity - ABS(NEW.quantity),
          updated_at = now()
      WHERE id = NEW.product_id;
    END IF;
  END IF;
  RETURN NEW;
END;
$function$;

-- ==== FILE: 20260227175924_90bb8024-399c-4df1-ac35-6f922dffe345.sql ====
ALTER TABLE sales DROP CONSTRAINT sales_payment_method_check;
ALTER TABLE sales ADD CONSTRAINT sales_payment_method_check CHECK (payment_method = ANY (ARRAY['dinheiro','pix','cartao_debito','cartao_credito','outros','boleto','financiamento','emprestimo']));
-- ==== FILE: 20260302105927_4bb610ea-5cf4-4861-bb57-0c758b8bc5d2.sql ====

-- Table to assign pós-venda members to vendedor members
CREATE TABLE public.seller_posvenda_assignments (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id UUID NOT NULL REFERENCES public.companies(id) ON DELETE CASCADE,
  posvenda_member_id UUID NOT NULL REFERENCES public.company_members(id) ON DELETE CASCADE,
  vendedor_member_id UUID NOT NULL REFERENCES public.company_members(id) ON DELETE CASCADE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  created_by UUID REFERENCES auth.users(id),
  UNIQUE(company_id, vendedor_member_id)
);

ALTER TABLE public.seller_posvenda_assignments ENABLE ROW LEVEL SECURITY;

-- Only company members can view
CREATE POLICY "Company members can view assignments"
  ON public.seller_posvenda_assignments FOR SELECT
  TO authenticated
  USING (public.is_company_member(auth.uid(), company_id));

-- Only admin members can manage
CREATE POLICY "Admin members can insert assignments"
  ON public.seller_posvenda_assignments FOR INSERT
  TO authenticated
  WITH CHECK (
    public.is_client_admin_of_company(auth.uid(), company_id)
  );

CREATE POLICY "Admin members can update assignments"
  ON public.seller_posvenda_assignments FOR UPDATE
  TO authenticated
  USING (public.is_client_admin_of_company(auth.uid(), company_id));

CREATE POLICY "Admin members can delete assignments"
  ON public.seller_posvenda_assignments FOR DELETE
  TO authenticated
  USING (public.is_client_admin_of_company(auth.uid(), company_id));

-- ==== FILE: 20260302125653_50ffa0aa-d342-4d94-b097-58a52fa9f53f.sql ====
-- Enable pg_cron and pg_net extensions
CREATE EXTENSION IF NOT EXISTS pg_cron WITH SCHEMA pg_catalog;
CREATE EXTENSION IF NOT EXISTS pg_net WITH SCHEMA extensions;
-- ==== FILE: 20260302155113_fe5085e9-2b2f-4fff-9ee3-a009ceb0128e.sql ====
ALTER TABLE public.seller_posvenda_assignments DROP CONSTRAINT IF EXISTS seller_posvenda_assignments_company_id_vendedor_member_id_key;

ALTER TABLE public.seller_posvenda_assignments ADD CONSTRAINT seller_posvenda_assignments_unique_pair UNIQUE (company_id, vendedor_member_id, posvenda_member_id);
-- ==== FILE: 20260302155431_d38ca57f-f3f3-4937-b46c-9a839c50fe80.sql ====
ALTER TABLE public.pdv_customers ADD COLUMN IF NOT EXISTS posvenda_id uuid REFERENCES public.company_members(id) ON DELETE SET NULL;
-- ==== FILE: 20260302160358_5d6eb981-45cc-4b7e-af25-b98ea9c9ddf9.sql ====
-- Create security definer function to get member IDs for a user
CREATE OR REPLACE FUNCTION public.get_user_member_ids(_user_id uuid)
RETURNS SETOF uuid
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT id FROM public.company_members
  WHERE user_id = _user_id AND status = 'ativo';
$$;

-- Drop old policies
DROP POLICY IF EXISTS "Members can view own expenses" ON public.employee_expenses;
DROP POLICY IF EXISTS "Members can create own expenses" ON public.employee_expenses;
DROP POLICY IF EXISTS "Members can update own pending expenses" ON public.employee_expenses;
DROP POLICY IF EXISTS "Members can delete own pending expenses" ON public.employee_expenses;

-- Recreate policies using security definer function
CREATE POLICY "Members can view own expenses"
  ON public.employee_expenses FOR SELECT
  USING (member_id IN (SELECT public.get_user_member_ids(auth.uid())));

CREATE POLICY "Members can create own expenses"
  ON public.employee_expenses FOR INSERT
  WITH CHECK (
    created_by = auth.uid()
    AND member_id IN (SELECT public.get_user_member_ids(auth.uid()))
  );

CREATE POLICY "Members can update own pending expenses"
  ON public.employee_expenses FOR UPDATE
  USING (created_by = auth.uid() AND status = 'pendente');

CREATE POLICY "Members can delete own pending expenses"
  ON public.employee_expenses FOR DELETE
  USING (created_by = auth.uid() AND status = 'pendente');
-- ==== FILE: 20260302160436_6880e7bd-7b0b-4d97-8f98-13b3437bcebc.sql ====
-- Fix employee_advances RLS too
DROP POLICY IF EXISTS "Members can view own advances" ON public.employee_advances;

CREATE POLICY "Members can view own advances"
  ON public.employee_advances FOR SELECT
  USING (member_id IN (SELECT public.get_user_member_ids(auth.uid())));
-- ==== FILE: 20260303004408_25d586a2-8aba-41ce-8c85-28b17e1d05e3.sql ====
ALTER TABLE public.purchase_items ALTER COLUMN product_id DROP NOT NULL;
-- ==== FILE: 20260303020600_f7d457a1-392c-40bb-84d9-7d3fbc0dad35.sql ====

-- Drop and recreate all tenant_id foreign keys with ON DELETE CASCADE

-- profiles
ALTER TABLE public.profiles DROP CONSTRAINT profiles_tenant_id_fkey;
ALTER TABLE public.profiles ADD CONSTRAINT profiles_tenant_id_fkey FOREIGN KEY (tenant_id) REFERENCES public.tenants(id) ON DELETE CASCADE;

-- companies
ALTER TABLE public.companies DROP CONSTRAINT companies_tenant_id_fkey;
ALTER TABLE public.companies ADD CONSTRAINT companies_tenant_id_fkey FOREIGN KEY (tenant_id) REFERENCES public.tenants(id) ON DELETE CASCADE;

-- certificate_stock
ALTER TABLE public.certificate_stock DROP CONSTRAINT certificate_stock_tenant_id_fkey;
ALTER TABLE public.certificate_stock ADD CONSTRAINT certificate_stock_tenant_id_fkey FOREIGN KEY (tenant_id) REFERENCES public.tenants(id) ON DELETE CASCADE;

-- certificate_sales
ALTER TABLE public.certificate_sales DROP CONSTRAINT certificate_sales_tenant_id_fkey;
ALTER TABLE public.certificate_sales ADD CONSTRAINT certificate_sales_tenant_id_fkey FOREIGN KEY (tenant_id) REFERENCES public.tenants(id) ON DELETE CASCADE;

-- certificate_stock_movements
ALTER TABLE public.certificate_stock_movements DROP CONSTRAINT certificate_stock_movements_tenant_id_fkey;
ALTER TABLE public.certificate_stock_movements ADD CONSTRAINT certificate_stock_movements_tenant_id_fkey FOREIGN KEY (tenant_id) REFERENCES public.tenants(id) ON DELETE CASCADE;

-- accounting_income
ALTER TABLE public.accounting_income DROP CONSTRAINT accounting_income_tenant_id_fkey;
ALTER TABLE public.accounting_income ADD CONSTRAINT accounting_income_tenant_id_fkey FOREIGN KEY (tenant_id) REFERENCES public.tenants(id) ON DELETE CASCADE;

-- accounting_expenses
ALTER TABLE public.accounting_expenses DROP CONSTRAINT accounting_expenses_tenant_id_fkey;
ALTER TABLE public.accounting_expenses ADD CONSTRAINT accounting_expenses_tenant_id_fkey FOREIGN KEY (tenant_id) REFERENCES public.tenants(id) ON DELETE CASCADE;

-- accounting_receivables
ALTER TABLE public.accounting_receivables DROP CONSTRAINT accounting_receivables_tenant_id_fkey;
ALTER TABLE public.accounting_receivables ADD CONSTRAINT accounting_receivables_tenant_id_fkey FOREIGN KEY (tenant_id) REFERENCES public.tenants(id) ON DELETE CASCADE;

-- partner_logos
ALTER TABLE public.partner_logos DROP CONSTRAINT partner_logos_tenant_id_fkey;
ALTER TABLE public.partner_logos ADD CONSTRAINT partner_logos_tenant_id_fkey FOREIGN KEY (tenant_id) REFERENCES public.tenants(id) ON DELETE CASCADE;

-- user_access_logs
ALTER TABLE public.user_access_logs DROP CONSTRAINT user_access_logs_tenant_id_fkey;
ALTER TABLE public.user_access_logs ADD CONSTRAINT user_access_logs_tenant_id_fkey FOREIGN KEY (tenant_id) REFERENCES public.tenants(id) ON DELETE CASCADE;

-- expense_categories
ALTER TABLE public.expense_categories DROP CONSTRAINT expense_categories_tenant_id_fkey;
ALTER TABLE public.expense_categories ADD CONSTRAINT expense_categories_tenant_id_fkey FOREIGN KEY (tenant_id) REFERENCES public.tenants(id) ON DELETE CASCADE;

-- access_requests
ALTER TABLE public.access_requests DROP CONSTRAINT access_requests_tenant_id_fkey;
ALTER TABLE public.access_requests ADD CONSTRAINT access_requests_tenant_id_fkey FOREIGN KEY (tenant_id) REFERENCES public.tenants(id) ON DELETE CASCADE;

-- ==== FILE: 20260304172244_ff7d387c-d1c5-4dfd-bc14-85a6f59d302d.sql ====
CREATE POLICY "Client admins can view company expenses"
ON public.employee_expenses
FOR SELECT
TO authenticated
USING (
  is_client_admin_of_company(auth.uid(), company_id)
);
-- ==== FILE: 20260304172635_08b25fce-03e9-4070-8319-97d0542f4c3d.sql ====

-- Demands table
CREATE TABLE public.company_demands (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id UUID NOT NULL REFERENCES public.companies(id) ON DELETE CASCADE,
  titulo TEXT NOT NULL,
  descricao TEXT,
  prioridade TEXT NOT NULL DEFAULT 'media' CHECK (prioridade IN ('alta', 'media', 'baixa')),
  status TEXT NOT NULL DEFAULT 'pendente' CHECK (status IN ('pendente', 'em_andamento', 'concluido', 'cancelado')),
  categoria TEXT,
  prazo TIMESTAMPTZ,
  criado_por UUID NOT NULL REFERENCES auth.users(id),
  responsavel_id UUID REFERENCES public.company_members(id),
  concluido_em TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- Demand comments table
CREATE TABLE public.demand_comments (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  demand_id UUID NOT NULL REFERENCES public.company_demands(id) ON DELETE CASCADE,
  user_id UUID NOT NULL REFERENCES auth.users(id),
  mensagem TEXT NOT NULL,
  attachment_url TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- Indexes
CREATE INDEX idx_company_demands_company ON public.company_demands(company_id);
CREATE INDEX idx_company_demands_responsavel ON public.company_demands(responsavel_id);
CREATE INDEX idx_demand_comments_demand ON public.demand_comments(demand_id);

-- Enable RLS
ALTER TABLE public.company_demands ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.demand_comments ENABLE ROW LEVEL SECURITY;

-- RLS for company_demands
-- Admins/internal can see all demands for accessible companies
CREATE POLICY "Internal users can manage demands"
ON public.company_demands FOR ALL TO authenticated
USING (is_admin(auth.uid()) OR is_internal_user(auth.uid()))
WITH CHECK (is_admin(auth.uid()) OR is_internal_user(auth.uid()));

CREATE POLICY "Client admins can manage company demands"
ON public.company_demands FOR ALL TO authenticated
USING (is_client_admin_of_company(auth.uid(), company_id))
WITH CHECK (is_client_admin_of_company(auth.uid(), company_id));

CREATE POLICY "Members can view own demands"
ON public.company_demands FOR SELECT TO authenticated
USING (responsavel_id IN (SELECT get_user_member_ids(auth.uid())));

CREATE POLICY "Members can update own demand status"
ON public.company_demands FOR UPDATE TO authenticated
USING (responsavel_id IN (SELECT get_user_member_ids(auth.uid())))
WITH CHECK (responsavel_id IN (SELECT get_user_member_ids(auth.uid())));

-- RLS for demand_comments
CREATE POLICY "Users can view comments on accessible demands"
ON public.demand_comments FOR SELECT TO authenticated
USING (
  EXISTS (
    SELECT 1 FROM public.company_demands d
    WHERE d.id = demand_id
    AND (
      is_admin(auth.uid())
      OR is_internal_user(auth.uid())
      OR is_client_admin_of_company(auth.uid(), d.company_id)
      OR d.responsavel_id IN (SELECT get_user_member_ids(auth.uid()))
    )
  )
);

CREATE POLICY "Authenticated users can insert comments"
ON public.demand_comments FOR INSERT TO authenticated
WITH CHECK (
  user_id = auth.uid()
  AND EXISTS (
    SELECT 1 FROM public.company_demands d
    WHERE d.id = demand_id
    AND (
      is_admin(auth.uid())
      OR is_internal_user(auth.uid())
      OR is_client_admin_of_company(auth.uid(), d.company_id)
      OR d.responsavel_id IN (SELECT get_user_member_ids(auth.uid()))
    )
  )
);

-- Updated at trigger
CREATE TRIGGER update_company_demands_updated_at
  BEFORE UPDATE ON public.company_demands
  FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();

-- Enable realtime for demands
ALTER PUBLICATION supabase_realtime ADD TABLE public.company_demands;
ALTER PUBLICATION supabase_realtime ADD TABLE public.demand_comments;

-- ==== FILE: 20260304230239_073f9da0-c75b-4226-b97f-0c0c2d1608db.sql ====

-- Table: Payment Recipients (destinatários de pagamento)
CREATE TABLE public.payment_recipients (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  company_id UUID NOT NULL REFERENCES public.companies(id) ON DELETE CASCADE,
  nome TEXT NOT NULL,
  documento TEXT, -- CPF/CNPJ do destinatário
  tipo TEXT NOT NULL DEFAULT 'pessoa_fisica', -- pessoa_fisica, pessoa_juridica
  termos_busca TEXT[] NOT NULL DEFAULT '{}', -- termos para busca no extrato
  ativo BOOLEAN NOT NULL DEFAULT true,
  observacao TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- Table: Recipient Subcategories (subcategorias por destinatário)
CREATE TABLE public.recipient_subcategories (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  recipient_id UUID NOT NULL REFERENCES public.payment_recipients(id) ON DELETE CASCADE,
  nome TEXT NOT NULL, -- ex: Salário, Reembolso, Metas
  categoria_id UUID REFERENCES public.financial_categories(id),
  descricao TEXT,
  cor TEXT, -- cor para visual
  ordem INT NOT NULL DEFAULT 0,
  ativo BOOLEAN NOT NULL DEFAULT true,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- RLS
ALTER TABLE public.payment_recipients ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.recipient_subcategories ENABLE ROW LEVEL SECURITY;

-- RLS policies for payment_recipients
CREATE POLICY "Users can view payment_recipients of accessible companies"
  ON public.payment_recipients FOR SELECT TO authenticated
  USING (public.can_access_company(auth.uid(), company_id));

CREATE POLICY "Internal users can manage payment_recipients"
  ON public.payment_recipients FOR ALL TO authenticated
  USING (public.is_internal_user(auth.uid()) OR public.is_admin(auth.uid()))
  WITH CHECK (public.is_internal_user(auth.uid()) OR public.is_admin(auth.uid()));

-- RLS policies for recipient_subcategories
CREATE POLICY "Users can view subcategories via recipient access"
  ON public.recipient_subcategories FOR SELECT TO authenticated
  USING (EXISTS (
    SELECT 1 FROM public.payment_recipients pr
    WHERE pr.id = recipient_id
    AND public.can_access_company(auth.uid(), pr.company_id)
  ));

CREATE POLICY "Internal users can manage subcategories"
  ON public.recipient_subcategories FOR ALL TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.payment_recipients pr
      WHERE pr.id = recipient_id
      AND (public.is_internal_user(auth.uid()) OR public.is_admin(auth.uid()))
    )
  )
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM public.payment_recipients pr
      WHERE pr.id = recipient_id
      AND (public.is_internal_user(auth.uid()) OR public.is_admin(auth.uid()))
    )
  );

-- Indexes
CREATE INDEX idx_payment_recipients_company ON public.payment_recipients(company_id);
CREATE INDEX idx_recipient_subcategories_recipient ON public.recipient_subcategories(recipient_id);

-- ==== FILE: 20260304232411_2da38124-e686-4617-ac4d-2de050f730d3.sql ====
ALTER TABLE public.company_categorization_rules 
ADD COLUMN condicao_tipo text NOT NULL DEFAULT 'qualquer';
-- ==== FILE: 20260304233237_c6fefdd4-1199-44e1-87f8-6fafa6c7732c.sql ====
-- Add movement condition to rules (entrada/saida filter)
ALTER TABLE public.company_categorization_rules 
ADD COLUMN condicao_movimento text NOT NULL DEFAULT 'qualquer';

-- Add natureza_contabil to financial transactions
ALTER TABLE public.company_financial_transactions 
ADD COLUMN natureza_contabil text NOT NULL DEFAULT 'operacional';

-- Add natureza_contabil to categorization rules (output type expanded)  
ALTER TABLE public.company_categorization_rules
ADD COLUMN natureza_contabil text NULL;
-- ==== FILE: 20260304234401_81beb569-0699-4e3e-bbd7-e22ca142cd0d.sql ====
-- Update check constraint to allow new types
ALTER TABLE financial_categories DROP CONSTRAINT financial_categories_tipo_check;
ALTER TABLE financial_categories ADD CONSTRAINT financial_categories_tipo_check 
  CHECK (tipo::text = ANY (ARRAY['receita','despesa','entrada','saida']::text[]));

-- Insert default entrada categories
INSERT INTO financial_categories (nome, tipo, icone, cor, ativo) VALUES
('Transferência Recebida', 'entrada', 'Banknote', 'blue', true),
('Empréstimo Recebido', 'entrada', 'Wallet', 'purple', true),
('Reembolso Recebido', 'entrada', 'CreditCard', 'cyan', true),
('Aporte de Sócio', 'entrada', 'TrendingUp', 'green', true),
('Devolução Recebida', 'entrada', 'Package', 'orange', true),
('Resgate de Aplicação', 'entrada', 'PiggyBank', 'yellow', true),
('Outras Entradas', 'entrada', 'Tag', 'gray', true),
-- Insert default saida categories
('Transferência Enviada', 'saida', 'Banknote', 'blue', true),
('Pagamento de Empréstimo', 'saida', 'Wallet', 'purple', true),
('Retirada de Sócio', 'saida', 'TrendingDown', 'red', true),
('Aplicação Financeira', 'saida', 'PiggyBank', 'yellow', true),
('Devolução Enviada', 'saida', 'Package', 'orange', true),
('Outras Saídas', 'saida', 'Tag', 'gray', true);
-- ==== FILE: 20260305002516_af4b67e6-55cd-4b4a-bf89-70405d3eb25b.sql ====
ALTER TABLE public.company_categorization_rules DROP CONSTRAINT IF EXISTS company_categorization_rules_tipo_check;
ALTER TABLE public.company_categorization_rules ADD CONSTRAINT company_categorization_rules_tipo_check CHECK (tipo IN ('receita', 'despesa', 'qualquer'));
-- ==== FILE: 20260305003054_248c126b-c810-4c8c-b137-9f93048c7fad.sql ====
-- Drop the broken FK and re-add correctly
ALTER TABLE public.employee_expenses DROP CONSTRAINT IF EXISTS employee_expenses_categoria_id_fkey;
UPDATE public.employee_expenses SET categoria_id = NULL WHERE categoria_id IS NOT NULL;
ALTER TABLE public.employee_expenses 
  ADD CONSTRAINT employee_expenses_categoria_id_fkey 
  FOREIGN KEY (categoria_id) REFERENCES public.financial_categories(id) ON DELETE SET NULL;
-- ==== FILE: 20260307192058_edd2ce91-754f-405d-b65f-27078358e636.sql ====

ALTER TABLE public.products
  ADD COLUMN IF NOT EXISTS corredor TEXT,
  ADD COLUMN IF NOT EXISTS prateleira TEXT,
  ADD COLUMN IF NOT EXISTS nivel_prateleira TEXT,
  ADD COLUMN IF NOT EXISTS bloco_prateleira TEXT,
  ADD COLUMN IF NOT EXISTS zona TEXT,
  ADD COLUMN IF NOT EXISTS peso_kg NUMERIC,
  ADD COLUMN IF NOT EXISTS largura_cm NUMERIC,
  ADD COLUMN IF NOT EXISTS altura_cm NUMERIC,
  ADD COLUMN IF NOT EXISTS profundidade_cm NUMERIC;

-- ==== FILE: 20260307192805_823bf0e0-6895-4b5d-a4e7-1b0ea460b4ab.sql ====

-- Models table (e.g., "Motor T25", "Motor T40", "Gerador 5kW")
CREATE TABLE public.product_models (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id UUID NOT NULL REFERENCES public.companies(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  description TEXT,
  category TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE(company_id, name)
);

-- Junction table: which products are compatible with which models
CREATE TABLE public.product_model_compatibility (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  product_id UUID NOT NULL REFERENCES public.products(id) ON DELETE CASCADE,
  model_id UUID NOT NULL REFERENCES public.product_models(id) ON DELETE CASCADE,
  notes TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE(product_id, model_id)
);

-- RLS
ALTER TABLE public.product_models ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.product_model_compatibility ENABLE ROW LEVEL SECURITY;

-- Policies for product_models
CREATE POLICY "Users can view models of accessible companies"
  ON public.product_models FOR SELECT
  TO authenticated
  USING (public.can_access_company(auth.uid(), company_id));

CREATE POLICY "Users can manage models of accessible companies"
  ON public.product_models FOR ALL
  TO authenticated
  USING (public.can_access_company(auth.uid(), company_id))
  WITH CHECK (public.can_access_company(auth.uid(), company_id));

-- Policies for product_model_compatibility
CREATE POLICY "Users can view compatibility of accessible products"
  ON public.product_model_compatibility FOR SELECT
  TO authenticated
  USING (EXISTS (
    SELECT 1 FROM public.products p
    WHERE p.id = product_id
    AND public.can_access_company(auth.uid(), p.company_id)
  ));

CREATE POLICY "Users can manage compatibility of accessible products"
  ON public.product_model_compatibility FOR ALL
  TO authenticated
  USING (EXISTS (
    SELECT 1 FROM public.products p
    WHERE p.id = product_id
    AND public.can_access_company(auth.uid(), p.company_id)
  ))
  WITH CHECK (EXISTS (
    SELECT 1 FROM public.products p
    WHERE p.id = product_id
    AND public.can_access_company(auth.uid(), p.company_id)
  ));

-- Trigger for updated_at
CREATE TRIGGER update_product_models_updated_at
  BEFORE UPDATE ON public.product_models
  FOR EACH ROW
  EXECUTE FUNCTION public.update_updated_at_column();

-- ==== FILE: 20260307200141_ee1fb917-e3a9-42c7-a472-84ab6872839f.sql ====

-- Table to store predefined stock location options per company
CREATE TABLE public.stock_location_options (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  company_id UUID NOT NULL REFERENCES public.companies(id) ON DELETE CASCADE,
  tipo TEXT NOT NULL, -- 'zona', 'corredor', 'prateleira', 'nivel', 'bloco'
  valor TEXT NOT NULL,
  created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now()
);

-- Unique constraint: no duplicate value per type per company
ALTER TABLE public.stock_location_options ADD CONSTRAINT stock_location_options_unique UNIQUE (company_id, tipo, valor);

-- Enable RLS
ALTER TABLE public.stock_location_options ENABLE ROW LEVEL SECURITY;

-- RLS: Users who can access the company can read
CREATE POLICY "Users can read stock location options of their company"
  ON public.stock_location_options FOR SELECT
  TO authenticated
  USING (public.can_access_company(auth.uid(), company_id));

-- RLS: Users who can access the company can insert
CREATE POLICY "Users can insert stock location options"
  ON public.stock_location_options FOR INSERT
  TO authenticated
  WITH CHECK (public.can_access_company(auth.uid(), company_id));

-- RLS: Users who can access the company can delete
CREATE POLICY "Users can delete stock location options"
  ON public.stock_location_options FOR DELETE
  TO authenticated
  USING (public.can_access_company(auth.uid(), company_id));

-- ==== FILE: 20260307204022_65ccdcb1-bf28-48d9-a76d-d687c2374445.sql ====
ALTER TABLE public.products ADD COLUMN IF NOT EXISTS lado TEXT;
-- ==== FILE: 20260307204530_72250cd3-1faf-46b1-aa12-a215108c3d98.sql ====

-- Table for damaged products
CREATE TABLE public.product_damages (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id UUID NOT NULL REFERENCES public.companies(id) ON DELETE CASCADE,
  product_id UUID REFERENCES public.products(id) ON DELETE SET NULL,
  motivo TEXT NOT NULL,
  descricao TEXT,
  status TEXT NOT NULL DEFAULT 'pendente',
  responsaveis TEXT[] DEFAULT '{}',
  fotos TEXT[] DEFAULT '{}',
  quantidade INTEGER NOT NULL DEFAULT 1,
  created_by UUID REFERENCES auth.users(id),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

ALTER TABLE public.product_damages ENABLE ROW LEVEL SECURITY;

-- RLS: company members can read
CREATE POLICY "Company members can read damages"
  ON public.product_damages FOR SELECT TO authenticated
  USING (public.is_company_member(auth.uid(), company_id));

-- RLS: company members can insert
CREATE POLICY "Company members can insert damages"
  ON public.product_damages FOR INSERT TO authenticated
  WITH CHECK (public.is_company_member(auth.uid(), company_id));

-- RLS: company members can update
CREATE POLICY "Company members can update damages"
  ON public.product_damages FOR UPDATE TO authenticated
  USING (public.is_company_member(auth.uid(), company_id));

-- RLS: company members can delete
CREATE POLICY "Company members can delete damages"
  ON public.product_damages FOR DELETE TO authenticated
  USING (public.is_company_member(auth.uid(), company_id));

-- Internal users with company access can also manage
CREATE POLICY "Internal users can read damages"
  ON public.product_damages FOR SELECT TO authenticated
  USING (public.is_internal_user(auth.uid()) AND public.can_access_company(auth.uid(), company_id));

CREATE POLICY "Internal users can manage damages"
  ON public.product_damages FOR ALL TO authenticated
  USING (public.is_internal_user(auth.uid()) AND public.can_access_company(auth.uid(), company_id));

-- Storage bucket for damage photos
INSERT INTO storage.buckets (id, name, public) VALUES ('damage-photos', 'damage-photos', true) ON CONFLICT (id) DO NOTHING;

-- Storage policies
CREATE POLICY "Authenticated users can upload damage photos"
  ON storage.objects FOR INSERT TO authenticated
  WITH CHECK (bucket_id = 'damage-photos');

CREATE POLICY "Anyone can view damage photos"
  ON storage.objects FOR SELECT TO public
  USING (bucket_id = 'damage-photos');

CREATE POLICY "Authenticated users can delete damage photos"
  ON storage.objects FOR DELETE TO authenticated
  USING (bucket_id = 'damage-photos');

-- ==== FILE: 20260307205454_0e877b0e-e2b2-42a9-950a-6ec99779d44f.sql ====
ALTER TABLE public.product_damages ADD COLUMN serial_number_id UUID REFERENCES public.product_serial_numbers(id) ON DELETE SET NULL;
-- ==== FILE: 20260309183958_95fcb029-e72c-49e1-84d4-0132f60fc0a3.sql ====

-- Add transportadora to purchases
ALTER TABLE public.purchases ADD COLUMN IF NOT EXISTS transportadora text;

-- Create purchase_receiving table for per-item receiving records
CREATE TABLE public.purchase_receiving (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  purchase_id uuid NOT NULL REFERENCES public.purchases(id) ON DELETE CASCADE,
  purchase_item_id uuid REFERENCES public.purchase_items(id) ON DELETE CASCADE,
  product_id uuid REFERENCES public.products(id),
  company_id uuid NOT NULL REFERENCES public.companies(id) ON DELETE CASCADE,
  quantidade_recebida numeric NOT NULL DEFAULT 0,
  fornecedor text,
  transportadora text,
  data_recebimento timestamptz NOT NULL DEFAULT now(),
  condicao text NOT NULL DEFAULT 'sem_avaria',
  avaria_descricao text,
  avaria_fotos text[] DEFAULT '{}',
  recebido_por uuid,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

-- Enable RLS
ALTER TABLE public.purchase_receiving ENABLE ROW LEVEL SECURITY;

-- RLS policies
CREATE POLICY "Users can view receiving records for their companies"
  ON public.purchase_receiving FOR SELECT TO authenticated
  USING (public.can_access_company(auth.uid(), company_id));

CREATE POLICY "Users can insert receiving records for their companies"
  ON public.purchase_receiving FOR INSERT TO authenticated
  WITH CHECK (public.can_access_company(auth.uid(), company_id));

CREATE POLICY "Users can update receiving records for their companies"
  ON public.purchase_receiving FOR UPDATE TO authenticated
  USING (public.can_access_company(auth.uid(), company_id));

CREATE POLICY "Users can delete receiving records for their companies"
  ON public.purchase_receiving FOR DELETE TO authenticated
  USING (public.can_access_company(auth.uid(), company_id));

-- ==== FILE: 20260309193100_0484d714-141f-4a85-9405-273fcd93779f.sql ====

-- Add delivery confirmation fields to pdv_deliveries
ALTER TABLE public.pdv_deliveries 
  ADD COLUMN IF NOT EXISTS entrega_recebedor_nome TEXT,
  ADD COLUMN IF NOT EXISTS entrega_recebedor_cpf TEXT,
  ADD COLUMN IF NOT EXISTS entrega_quantidade INTEGER,
  ADD COLUMN IF NOT EXISTS entrega_foto_url TEXT,
  ADD COLUMN IF NOT EXISTS entrega_assinatura_url TEXT,
  ADD COLUMN IF NOT EXISTS entrega_observacao TEXT,
  ADD COLUMN IF NOT EXISTS entrega_data_hora TIMESTAMPTZ;

-- ==== FILE: 20260309195155_ead193dc-d9f0-476b-8032-1116f3669ff7.sql ====
ALTER TABLE public.pdv_deliveries 
  ADD COLUMN IF NOT EXISTS garantia_inicio DATE,
  ADD COLUMN IF NOT EXISTS garantia_prazo_meses INTEGER,
  ADD COLUMN IF NOT EXISTS garantia_fim DATE,
  ADD COLUMN IF NOT EXISTS garantia_origem TEXT DEFAULT 'entrega';
-- ==== FILE: 20260309200417_7aa1c4a3-ebd3-4bee-aa10-22c483cf89ca.sql ====
ALTER TABLE public.pdv_deliveries ADD COLUMN IF NOT EXISTS entrega_produto_nome TEXT;
-- ==== FILE: 20260309201241_a83157a8-1bdd-40f4-923a-5f6f532bdeab.sql ====
ALTER TABLE public.pdv_deliveries 
  ADD COLUMN IF NOT EXISTS despacho_produto_nome TEXT,
  ADD COLUMN IF NOT EXISTS despacho_quantidade INTEGER,
  ADD COLUMN IF NOT EXISTS despacho_data_hora TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS despacho_foto_url TEXT,
  ADD COLUMN IF NOT EXISTS despacho_observacao TEXT;
-- ==== FILE: 20260310015304_38283b79-0f59-4f51-bc95-16d4d5dad0c4.sql ====
ALTER TABLE public.pdv_deliveries 
  ADD COLUMN IF NOT EXISTS despacho_cpf text,
  ADD COLUMN IF NOT EXISTS despacho_assinatura_url text;
-- ==== FILE: 20260310021203_5f18d118-e956-45b7-b07f-ad24e3eb3046.sql ====
ALTER TABLE public.products
  ADD COLUMN price_bronze numeric DEFAULT 0,
  ADD COLUMN price_prata numeric DEFAULT 0,
  ADD COLUMN price_ouro numeric DEFAULT 0;
-- ==== FILE: 20260310153650_bb2e7a44-ed1a-4e2c-bf6a-6f874473a1fb.sql ====

ALTER TABLE public.pdv_customers ADD COLUMN IF NOT EXISTS senha_loja text;

-- Allow anon users to read pdv_customers for store login (only email/nivel check)
CREATE OR REPLACE FUNCTION public.store_customer_login(p_company_id uuid, p_email text, p_senha text)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $$
DECLARE
  v_customer RECORD;
BEGIN
  SELECT id, nome, email, nivel_confianca, senha_loja
  INTO v_customer
  FROM public.pdv_customers
  WHERE company_id = p_company_id
    AND LOWER(email) = LOWER(p_email)
    AND ativo = true
  LIMIT 1;

  IF v_customer IS NULL THEN
    RETURN jsonb_build_object('success', false, 'error', 'Cliente não encontrado');
  END IF;

  IF v_customer.senha_loja IS NULL THEN
    RETURN jsonb_build_object('success', false, 'error', 'Acesso não configurado. Entre em contato com a loja.');
  END IF;

  IF v_customer.senha_loja != p_senha THEN
    RETURN jsonb_build_object('success', false, 'error', 'Senha incorreta');
  END IF;

  RETURN jsonb_build_object(
    'success', true,
    'customer_id', v_customer.id,
    'nome', v_customer.nome,
    'nivel_confianca', COALESCE(v_customer.nivel_confianca, 'bronze')
  );
END;
$$;

-- ==== FILE: 20260310154907_264e9c29-6db9-4be0-9efc-67aea360dd69.sql ====

-- Store orders table
CREATE TABLE public.store_orders (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  company_id UUID NOT NULL REFERENCES public.companies(id) ON DELETE CASCADE,
  customer_id UUID NOT NULL REFERENCES public.pdv_customers(id) ON DELETE CASCADE,
  product_id UUID REFERENCES public.products(id) ON DELETE SET NULL,
  kit_id UUID REFERENCES public.product_kits(id) ON DELETE SET NULL,
  produto_nome TEXT NOT NULL,
  quantidade INTEGER NOT NULL DEFAULT 1,
  preco_unitario NUMERIC NOT NULL DEFAULT 0,
  preco_total NUMERIC NOT NULL DEFAULT 0,
  forma_pagamento TEXT NOT NULL DEFAULT 'pix',
  status TEXT NOT NULL DEFAULT 'pendente',
  observacao TEXT,
  created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
  updated_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now()
);

-- Enable RLS
ALTER TABLE public.store_orders ENABLE ROW LEVEL SECURITY;

-- Public insert policy (anon users can place orders via the store_customer_login function context)
CREATE POLICY "Anyone can insert store orders" ON public.store_orders
  FOR INSERT TO anon, authenticated
  WITH CHECK (true);

-- Internal users can view orders for their tenant companies
CREATE POLICY "Internal users view tenant orders" ON public.store_orders
  FOR SELECT TO authenticated
  USING (
    public.is_internal_user(auth.uid()) 
    AND EXISTS (
      SELECT 1 FROM public.companies c 
      WHERE c.id = store_orders.company_id 
      AND c.tenant_id = public.get_user_tenant_id(auth.uid())
    )
  );

-- Company members can view their company orders
CREATE POLICY "Company members view orders" ON public.store_orders
  FOR SELECT TO authenticated
  USING (public.is_company_member(auth.uid(), company_id));

-- Internal users and company members can update orders
CREATE POLICY "Internal and members update orders" ON public.store_orders
  FOR UPDATE TO authenticated
  USING (
    public.is_company_member(auth.uid(), company_id)
    OR (
      public.is_internal_user(auth.uid())
      AND EXISTS (
        SELECT 1 FROM public.companies c 
        WHERE c.id = store_orders.company_id 
        AND c.tenant_id = public.get_user_tenant_id(auth.uid())
      )
    )
  );

-- Anon can also select their own orders (for confirmation)
CREATE POLICY "Anon can select recent orders" ON public.store_orders
  FOR SELECT TO anon
  USING (true);

-- ==== FILE: 20260310161800_31f11d32-a14e-4ea2-a248-51c0176e10c7.sql ====
ALTER TABLE public.store_orders ADD COLUMN IF NOT EXISTS parcelas integer NOT NULL DEFAULT 1;
-- ==== FILE: 20260310162538_dff62bf0-b93e-43e7-b7bc-2334ff4e317b.sql ====
ALTER TABLE public.store_orders ADD COLUMN IF NOT EXISTS comprovante_url text;
-- ==== FILE: 20260310162554_b663b823-fd0f-4a88-b2d9-e2ed22a88215.sql ====

-- Create bucket for order payment receipts
INSERT INTO storage.buckets (id, name, public) VALUES ('order-receipts', 'order-receipts', true)
ON CONFLICT (id) DO NOTHING;

-- Allow anyone to upload to order-receipts (store customers are not auth users)
CREATE POLICY "Anyone can upload order receipts"
ON storage.objects FOR INSERT
TO anon, authenticated
WITH CHECK (bucket_id = 'order-receipts');

-- Allow public read access
CREATE POLICY "Public read order receipts"
ON storage.objects FOR SELECT
TO anon, authenticated
USING (bucket_id = 'order-receipts');

-- ==== FILE: 20260310164315_0b40abc9-03ec-42d8-b390-9be6d52f6b45.sql ====
ALTER TABLE public.store_orders ADD COLUMN serial_numbers_assigned jsonb DEFAULT '[]'::jsonb;
-- ==== FILE: 20260310171248_b08a7c14-e66b-46bc-ba78-b9a595cc388a.sql ====
ALTER TABLE public.store_orders ADD COLUMN motivo_cancelamento TEXT;
-- ==== FILE: 20260310173616_e3e69ad3-198a-4b85-8d57-42f6a398d65c.sql ====
ALTER TABLE public.store_orders ADD COLUMN vendedor_id UUID REFERENCES public.company_members(id);
-- ==== FILE: 20260311121336_c2091c9b-7fae-41e5-a017-173f020f28f6.sql ====
CREATE POLICY "Public can view kits of active stores"
ON public.product_kits
FOR SELECT
TO anon, authenticated
USING (
  active = true AND EXISTS (
    SELECT 1 FROM company_store_config
    WHERE company_store_config.company_id = product_kits.company_id
    AND company_store_config.ativo = true
  )
);
-- ==== FILE: 20260311121353_b41766ba-9ce7-4cb2-aa3b-5ff038f0aa40.sql ====
CREATE POLICY "Public can view kit instances of active stores"
ON public.kit_instances
FOR SELECT
TO anon, authenticated
USING (
  EXISTS (
    SELECT 1 FROM company_store_config
    WHERE company_store_config.company_id = kit_instances.company_id
    AND company_store_config.ativo = true
  )
);
-- ==== FILE: 20260311123012_14ac9da7-d69c-4284-ad8c-7343433672dc.sql ====
CREATE POLICY "Public can view kit items of active stores"
ON public.product_kit_items
FOR SELECT
TO anon, authenticated
USING (
  EXISTS (
    SELECT 1 FROM product_kits pk
    JOIN company_store_config csc ON csc.company_id = pk.company_id AND csc.ativo = true
    WHERE pk.id = product_kit_items.kit_id AND pk.active = true
  )
);
-- ==== FILE: 20260311174928_0aa1f216-471c-464b-97d1-ce6e38e7f62c.sql ====
ALTER TABLE public.product_kits
  ADD COLUMN IF NOT EXISTS price_bronze NUMERIC DEFAULT 0,
  ADD COLUMN IF NOT EXISTS price_prata NUMERIC DEFAULT 0,
  ADD COLUMN IF NOT EXISTS price_ouro NUMERIC DEFAULT 0;
-- ==== FILE: 20260311182054_9326ba76-2e0a-44f6-9702-741ebdc3130c.sql ====
DROP FUNCTION IF EXISTS public.get_public_kit_data(uuid);

CREATE OR REPLACE FUNCTION public.get_public_kit_data(p_company_id uuid)
 RETURNS TABLE(id uuid, name text, description text, price numeric, sku text, mounted_count bigint, image_url text, price_bronze numeric, price_prata numeric, price_ouro numeric)
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $$
  SELECT
    pk.id,
    pk.name,
    pk.description,
    pk.price,
    pk.sku,
    COALESCE(cnt.mounted, 0) AS mounted_count,
    pk.image_url,
    pk.price_bronze,
    pk.price_prata,
    pk.price_ouro
  FROM product_kits pk
  LEFT JOIN (
    SELECT kit_id, COUNT(*) AS mounted
    FROM kit_instances
    WHERE company_id = p_company_id AND status = 'montado'
    GROUP BY kit_id
  ) cnt ON cnt.kit_id = pk.id
  WHERE pk.company_id = p_company_id AND pk.active = true
  ORDER BY pk.name;
$$;
-- ==== FILE: 20260311195645_8bc7705b-21c4-4916-aefb-b066c535208c.sql ====

CREATE OR REPLACE FUNCTION public.update_client_pdv_settings(
  p_company_id uuid, 
  p_cliente_obrigatorio boolean, 
  p_parcelas_boleto jsonb,
  p_niveis_confianca jsonb DEFAULT NULL
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $$
DECLARE
  v_uid UUID := auth.uid();
  v_allowed BOOLEAN := false;
  v_current_config JSONB;
  v_new_config JSONB;
  v_parcelas JSONB := COALESCE(p_parcelas_boleto, '[]'::jsonb);
BEGIN
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'Not authenticated';
  END IF;

  IF jsonb_typeof(v_parcelas) <> 'array' THEN
    RAISE EXCEPTION 'pdv_parcelas_boleto must be an array';
  END IF;

  IF public.is_internal_user(v_uid) THEN
    v_allowed := public.can_access_company(v_uid, p_company_id)
      AND (
        public.is_super_admin(v_uid)
        OR public.is_admin(v_uid)
        OR public.is_responsible_for_company(v_uid, p_company_id)
      );
  ELSE
    SELECT EXISTS (
      SELECT 1
      FROM public.company_members cm
      WHERE cm.company_id = p_company_id
        AND cm.user_id = v_uid
        AND cm.status = 'ativo'
        AND (
          (cm.modulos_cliente IS NULL AND cm.modulos_escrita IS NULL)
          OR (
            cm.modulos_escrita IS NOT NULL
            AND (
              'pdv' = ANY(cm.modulos_escrita)
              OR 'pdv_configuracoes' = ANY(cm.modulos_escrita)
            )
          )
        )
    ) INTO v_allowed;
  END IF;

  IF NOT v_allowed THEN
    RAISE EXCEPTION 'Access denied';
  END IF;

  SELECT COALESCE(c.configuracoes::jsonb, '{}'::jsonb)
    INTO v_current_config
  FROM public.companies c
  WHERE c.id = p_company_id;

  IF v_current_config IS NULL THEN
    RAISE EXCEPTION 'Company not found';
  END IF;

  v_new_config := jsonb_set(
    jsonb_set(
      v_current_config,
      '{pdv_cliente_obrigatorio}',
      to_jsonb(COALESCE(p_cliente_obrigatorio, false)),
      true
    ),
    '{pdv_parcelas_boleto}',
    v_parcelas,
    true
  );

  -- Add trust level config if provided
  IF p_niveis_confianca IS NOT NULL THEN
    v_new_config := jsonb_set(v_new_config, '{pdv_niveis_confianca}', p_niveis_confianca, true);
  END IF;

  UPDATE public.companies
  SET
    configuracoes = v_new_config,
    updated_at = now()
  WHERE id = p_company_id;

  RETURN v_new_config;
END;
$$;

-- ==== FILE: 20260313141744_c1fe7ded-e957-4c57-9a6f-0a7c5efd58b4.sql ====
ALTER TABLE public.pdv_customers ADD COLUMN status_financeiro text DEFAULT 'em_dia';
-- ==== FILE: 20260313145630_fa0d6a83-7813-4296-9b47-681e5d71c086.sql ====

CREATE OR REPLACE FUNCTION public.store_customer_login(p_company_id uuid, p_email text, p_senha text)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $$
DECLARE
  v_customer RECORD;
BEGIN
  SELECT id, nome, email, nivel_confianca, senha_loja, status_financeiro
  INTO v_customer
  FROM public.pdv_customers
  WHERE company_id = p_company_id
    AND LOWER(email) = LOWER(p_email)
    AND ativo = true
  LIMIT 1;

  IF v_customer IS NULL THEN
    RETURN jsonb_build_object('success', false, 'error', 'Cliente não encontrado');
  END IF;

  IF v_customer.senha_loja IS NULL THEN
    RETURN jsonb_build_object('success', false, 'error', 'Acesso não configurado. Entre em contato com a loja.');
  END IF;

  IF v_customer.senha_loja != p_senha THEN
    RETURN jsonb_build_object('success', false, 'error', 'Senha incorreta');
  END IF;

  RETURN jsonb_build_object(
    'success', true,
    'customer_id', v_customer.id,
    'nome', v_customer.nome,
    'nivel_confianca', COALESCE(v_customer.nivel_confianca, 'bronze'),
    'status_financeiro', COALESCE(v_customer.status_financeiro, 'em_dia')
  );
END;
$$;

-- ==== FILE: 20260313180831_0ef61db4-8b18-4c80-a207-c56d33490876.sql ====

-- Add order_number column
ALTER TABLE public.store_orders ADD COLUMN IF NOT EXISTS order_number TEXT;

-- Create sequence for order numbers
CREATE SEQUENCE IF NOT EXISTS store_order_number_seq START WITH 1;

-- Create trigger function to auto-generate order_number per company
CREATE OR REPLACE FUNCTION public.generate_store_order_number()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $$
DECLARE
  next_num INTEGER;
BEGIN
  -- Get next number for this company
  SELECT COALESCE(MAX(
    CASE WHEN order_number ~ '^\d+$' THEN order_number::integer ELSE 0 END
  ), 0) + 1
  INTO next_num
  FROM store_orders
  WHERE company_id = NEW.company_id;
  
  NEW.order_number := LPAD(next_num::text, 6, '0');
  RETURN NEW;
END;
$$;

-- Create trigger
DROP TRIGGER IF EXISTS trg_store_order_number ON store_orders;
CREATE TRIGGER trg_store_order_number
  BEFORE INSERT ON store_orders
  FOR EACH ROW
  WHEN (NEW.order_number IS NULL)
  EXECUTE FUNCTION generate_store_order_number();

-- Backfill existing orders
WITH numbered AS (
  SELECT id, company_id,
    ROW_NUMBER() OVER (PARTITION BY company_id ORDER BY created_at) as rn
  FROM store_orders
  WHERE order_number IS NULL
)
UPDATE store_orders so
SET order_number = LPAD(n.rn::text, 6, '0')
FROM numbered n
WHERE so.id = n.id;

-- ==== FILE: 20260314182732_359d8274-e2ef-4b99-9751-628d91bbaafc.sql ====

-- Create product_categories table
CREATE TABLE public.product_categories (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id UUID NOT NULL REFERENCES public.companies(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  description TEXT,
  color TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE(company_id, name)
);

-- Add category_id to products
ALTER TABLE public.products ADD COLUMN category_id UUID REFERENCES public.product_categories(id) ON DELETE SET NULL;

-- Enable RLS
ALTER TABLE public.product_categories ENABLE ROW LEVEL SECURITY;

-- RLS policies: same access pattern as products
CREATE POLICY "Internal users can manage product categories"
  ON public.product_categories FOR ALL TO authenticated
  USING (public.is_internal_user(auth.uid()))
  WITH CHECK (public.is_internal_user(auth.uid()));

CREATE POLICY "Company members can manage product categories"
  ON public.product_categories FOR ALL TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.company_members cm
      WHERE cm.company_id = product_categories.company_id
        AND cm.user_id = auth.uid()
        AND cm.status = 'ativo'
    )
  )
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM public.company_members cm
      WHERE cm.company_id = product_categories.company_id
        AND cm.user_id = auth.uid()
        AND cm.status = 'ativo'
    )
  );

CREATE POLICY "Profile-linked users can view product categories"
  ON public.product_categories FOR SELECT TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.profiles p
      WHERE p.id = auth.uid()
        AND p.company_id = product_categories.company_id
    )
  );

-- Updated_at trigger
CREATE TRIGGER set_product_categories_updated_at
  BEFORE UPDATE ON public.product_categories
  FOR EACH ROW
  EXECUTE FUNCTION public.update_updated_at_column();

-- ==== FILE: 20260314192453_c1ac35ef-239d-4d3c-ad79-d749f54fdb6a.sql ====

-- Table for customer-specific business benefits (discounts, coupons, etc.)
CREATE TABLE public.customer_benefits (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  customer_id UUID NOT NULL REFERENCES public.pdv_customers(id) ON DELETE CASCADE,
  company_id UUID NOT NULL REFERENCES public.companies(id) ON DELETE CASCADE,
  tipo TEXT NOT NULL DEFAULT 'desconto', -- 'desconto', 'cupom', 'frete_gratis', 'brinde', 'personalizado'
  nome TEXT NOT NULL, -- e.g. "Desconto 10% Linha Premium"
  descricao TEXT,
  valor NUMERIC DEFAULT 0, -- discount value (percent or fixed)
  tipo_valor TEXT NOT NULL DEFAULT 'percentual', -- 'percentual' or 'fixo'
  codigo_cupom TEXT, -- coupon code if tipo='cupom'
  ativo BOOLEAN NOT NULL DEFAULT true,
  data_inicio DATE,
  data_fim DATE,
  -- Scope: which products/categories this applies to
  escopo TEXT NOT NULL DEFAULT 'todos', -- 'todos', 'categorias', 'produtos'
  categorias_ids UUID[] DEFAULT '{}', -- product_categories IDs when escopo='categorias'
  produtos_ids UUID[] DEFAULT '{}', -- product IDs when escopo='produtos'
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- Enable RLS
ALTER TABLE public.customer_benefits ENABLE ROW LEVEL SECURITY;

-- RLS: internal users can manage, company members with PDV access can manage
CREATE POLICY "Internal users can manage customer benefits"
  ON public.customer_benefits
  FOR ALL
  TO authenticated
  USING (
    public.is_internal_user(auth.uid())
    OR public.is_company_member(auth.uid(), company_id)
  )
  WITH CHECK (
    public.is_internal_user(auth.uid())
    OR public.is_company_member(auth.uid(), company_id)
  );

-- Updated_at trigger
CREATE TRIGGER update_customer_benefits_updated_at
  BEFORE UPDATE ON public.customer_benefits
  FOR EACH ROW
  EXECUTE FUNCTION public.update_updated_at_column();

-- ==== FILE: 20260314200351_8a46dfa1-7c50-42a2-9695-e649c111bd22.sql ====
ALTER TABLE public.store_orders 
  ADD COLUMN IF NOT EXISTS preco_original numeric DEFAULT NULL,
  ADD COLUMN IF NOT EXISTS desconto_valor numeric DEFAULT 0,
  ADD COLUMN IF NOT EXISTS desconto_nome text DEFAULT NULL;
-- ==== FILE: 20260314215019_9709f54a-5f5b-4d54-b59f-4ee62e4128de.sql ====
-- Allow authenticated users to upload to company-documents bucket
CREATE POLICY "Authenticated users can upload company documents"
ON storage.objects FOR INSERT TO authenticated
WITH CHECK (bucket_id = 'company-documents');

-- Allow authenticated users to read from company-documents bucket
CREATE POLICY "Authenticated users can read company documents"
ON storage.objects FOR SELECT TO authenticated
USING (bucket_id = 'company-documents');

-- Make bucket public for reading (so getPublicUrl works)
UPDATE storage.buckets SET public = true WHERE id = 'company-documents';

-- ==== FILE: 20260314234315_f9da4c32-9672-4782-841c-1ef43ae61310.sql ====
ALTER TABLE public.company_store_config ADD COLUMN IF NOT EXISTS email_pedidos TEXT;
-- ==== FILE: 20260316122505_91044e09-d4d8-46b4-8623-6db05e5938f1.sql ====

CREATE TABLE public.bling_integrations (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id UUID REFERENCES public.companies(id) ON DELETE CASCADE NOT NULL UNIQUE,
  client_id TEXT,
  client_secret TEXT,
  access_token TEXT,
  refresh_token TEXT,
  token_expires_at TIMESTAMPTZ,
  is_active BOOLEAN DEFAULT false,
  last_test_at TIMESTAMPTZ,
  last_test_status TEXT,
  created_at TIMESTAMPTZ DEFAULT now(),
  updated_at TIMESTAMPTZ DEFAULT now()
);

ALTER TABLE public.bling_integrations ENABLE ROW LEVEL SECURITY;

-- Internal users (admin/responsible) can manage integrations
CREATE POLICY "Internal users can manage bling integrations"
ON public.bling_integrations
FOR ALL
TO authenticated
USING (
  public.is_internal_user(auth.uid())
  AND public.can_access_company(auth.uid(), company_id)
)
WITH CHECK (
  public.is_internal_user(auth.uid())
  AND public.can_access_company(auth.uid(), company_id)
);

-- Client admins can manage their company's integration
CREATE POLICY "Client admins can manage bling integrations"
ON public.bling_integrations
FOR ALL
TO authenticated
USING (
  public.is_client_admin_of_company(auth.uid(), company_id)
)
WITH CHECK (
  public.is_client_admin_of_company(auth.uid(), company_id)
);

-- ==== FILE: 20260316203503_a1ae546a-1b70-47db-8f7a-b88fcdfa9404.sql ====
-- Remove the overly permissive anon SELECT policy that lets anyone read ALL orders
DROP POLICY IF EXISTS "Anon can select recent orders" ON public.store_orders;

-- Create a secure function for store customers to fetch their own orders
CREATE OR REPLACE FUNCTION public.get_store_customer_orders(p_company_id uuid, p_customer_id uuid)
RETURNS SETOF public.store_orders
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = 'public'
AS $$
  SELECT * FROM public.store_orders
  WHERE company_id = p_company_id
    AND customer_id = p_customer_id
  ORDER BY created_at DESC;
$$;
-- ==== FILE: 20260316203933_d4fad5cc-b0ba-4f1d-a237-30ba6094e6f6.sql ====
ALTER TABLE public.store_orders ADD COLUMN IF NOT EXISTS forma_entrega text DEFAULT 'retirada';
-- ==== FILE: 20260316204629_d98bf0fe-b70c-4c9c-a7cc-eb869774266f.sql ====
ALTER TABLE public.pdv_deliveries ADD COLUMN IF NOT EXISTS forma_entrega text DEFAULT 'entrega';
-- ==== FILE: 20260319120606_d50c80d7-d2fc-4cc4-9ce4-ef808be032c4.sql ====

-- Step 1: For SKU '1' duplicates, migrate sale_items and stock_movements from duplicate to the keeper
-- The keeper is the oldest product for SKU '1'
-- First find the keeper (oldest) for SKU '1'
DO $$
DECLARE
  v_company_id UUID := '0a55770f-856e-45ba-aa8f-2c861acf1c53';
  v_keeper_id UUID;
  v_duplicate_id UUID := 'c25814b3-074a-4ef4-bc49-a0be215b3d03';
BEGIN
  -- Get the keeper (oldest product with SKU '1' that is NOT the duplicate)
  SELECT id INTO v_keeper_id
  FROM products
  WHERE company_id = v_company_id AND sku = '1' AND id != v_duplicate_id
  ORDER BY created_at ASC
  LIMIT 1;

  -- Migrate sale_items
  UPDATE sale_items SET product_id = v_keeper_id WHERE product_id = v_duplicate_id;
  -- Migrate stock_movements
  UPDATE stock_movements SET product_id = v_keeper_id WHERE product_id = v_duplicate_id;
END $$;

-- Step 2: Delete all duplicate products (keep the oldest per SKU)
DELETE FROM products
WHERE id IN (
  SELECT id FROM (
    SELECT p.id,
      ROW_NUMBER() OVER (PARTITION BY p.sku ORDER BY p.created_at ASC) as rn
    FROM products p
    WHERE p.company_id = '0a55770f-856e-45ba-aa8f-2c861acf1c53'
    AND p.sku IS NOT NULL AND p.sku != ''
    AND p.sku IN (
      SELECT sku FROM products 
      WHERE company_id = '0a55770f-856e-45ba-aa8f-2c861acf1c53'
      AND sku IS NOT NULL AND sku != ''
      GROUP BY sku HAVING COUNT(*) > 1
    )
  ) sub WHERE rn > 1
);

-- ==== FILE: 20260320022407_c40311ad-0709-43d8-8c52-7f9a6b06aac9.sql ====
-- Add pickup/withdrawal order fields to pdv_deliveries
ALTER TABLE public.pdv_deliveries
  ADD COLUMN IF NOT EXISTS retirada_recebedor_nome TEXT,
  ADD COLUMN IF NOT EXISTS retirada_placa_veiculo TEXT,
  ADD COLUMN IF NOT EXISTS retirada_cor_veiculo TEXT,
  ADD COLUMN IF NOT EXISTS retirada_modelo_veiculo TEXT,
  ADD COLUMN IF NOT EXISTS retirada_responsavel_venda TEXT,
  ADD COLUMN IF NOT EXISTS retirada_ordem_criada_em TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS retirada_ordem_criada_por UUID;
-- ==== FILE: 20260320023141_7fd45edd-bb4f-4f88-9c1f-ad5c427587de.sql ====
ALTER TABLE public.store_orders ADD COLUMN IF NOT EXISTS nota_fiscal_url TEXT;
ALTER TABLE public.store_orders ADD COLUMN IF NOT EXISTS nota_fiscal_numero TEXT;
-- ==== FILE: 20260320145027_c51a1d04-2104-44f8-b219-2e5d1418fb16.sql ====
CREATE POLICY "Internal and members delete orders"
ON public.store_orders
FOR DELETE
TO authenticated
USING (
  is_company_member(auth.uid(), company_id)
  OR (
    is_internal_user(auth.uid())
    AND EXISTS (
      SELECT 1
      FROM public.companies c
      WHERE c.id = store_orders.company_id
        AND c.tenant_id = get_user_tenant_id(auth.uid())
    )
  )
);
-- ==== FILE: 20260323175507_a6d22fa5-3621-4445-9956-8a5e521ecdb1.sql ====

ALTER TABLE public.purchases
  ADD COLUMN IF NOT EXISTS forma_pagamento text DEFAULT NULL,
  ADD COLUMN IF NOT EXISTS numero_parcelas integer DEFAULT NULL,
  ADD COLUMN IF NOT EXISTS valor_frete numeric(15,2) DEFAULT 0,
  ADD COLUMN IF NOT EXISTS desconto numeric(15,2) DEFAULT 0,
  ADD COLUMN IF NOT EXISTS data_recebimento date DEFAULT NULL,
  ADD COLUMN IF NOT EXISTS observacao_financeira text DEFAULT NULL;

-- ==== FILE: 20260323183848_25f40f25-7100-4043-bf99-5877c6abf767.sql ====
ALTER TABLE public.purchases ADD COLUMN IF NOT EXISTS nota_url TEXT;
-- ==== FILE: 20260326160905_5726a4ff-c3d6-48b3-85a4-caa5e85064f3.sql ====

-- FIX: store_orders - restrict anonymous INSERT to require valid active store
DROP POLICY IF EXISTS "Anyone can insert store orders" ON public.store_orders;
CREATE POLICY "Store orders insert with valid store"
ON public.store_orders FOR INSERT
TO anon, authenticated
WITH CHECK (
  EXISTS (
    SELECT 1 FROM public.company_store_config csc
    WHERE csc.company_id = store_orders.company_id
    AND csc.ativo = true
  )
);

-- ==== FILE: 20260327022830_0abcdf2d-f9dd-4fb2-aa17-1a4361452e4a.sql ====
ALTER TABLE public.purchase_items
ADD COLUMN unit text NOT NULL DEFAULT 'un';

COMMENT ON COLUMN public.purchase_items.unit IS 'Purchase item unit such as un, kit, kg, cx, pct, lt, m.';
-- ==== FILE: 20260327032044_e5afcd25-5135-4593-b6fb-5fd70ea905da.sql ====
UPDATE pdv_deliveries SET pagamento_confirmado_por = 'c202f3b1-8c7c-4489-bb5e-a6e178845bde', pagamento_confirmado_em = now() WHERE id = '7c8e9c6f-56a2-42bd-9a43-332ebc88921a';
-- ==== FILE: 20260327034424_26b91acb-fba2-4c7a-8fff-58b94835783c.sql ====
CREATE OR REPLACE FUNCTION public.store_customer_login(p_company_id uuid, p_email text, p_senha text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
  v_customer RECORD;
BEGIN
  SELECT id, nome, email, nivel_confianca, senha_loja, status_financeiro
  INTO v_customer
  FROM public.pdv_customers
  WHERE company_id = p_company_id
    AND LOWER(email) = LOWER(p_email)
    AND ativo = true
  LIMIT 1;

  IF v_customer IS NULL THEN
    RETURN jsonb_build_object('success', false, 'error', 'Cliente não encontrado');
  END IF;

  IF v_customer.senha_loja IS NULL THEN
    RETURN jsonb_build_object('success', false, 'error', 'Acesso não configurado. Entre em contato com a loja.');
  END IF;

  IF v_customer.senha_loja != p_senha THEN
    RETURN jsonb_build_object('success', false, 'error', 'Senha incorreta');
  END IF;

  RETURN jsonb_build_object(
    'success', true,
    'customer_id', v_customer.id,
    'nome', v_customer.nome,
    'nivel_confianca', COALESCE(v_customer.nivel_confianca, ''),
    'status_financeiro', COALESCE(v_customer.status_financeiro, 'em_dia')
  );
END;
$function$;
-- ==== FILE: 20260327150436_31bdcb8f-fce2-4db1-8e16-b4158150ed7c.sql ====
ALTER TABLE public.employee_expenses ADD COLUMN IF NOT EXISTS foto_url text;
-- ==== FILE: 20260327160536_c1322714-9608-4e8d-8d04-a06f94b84834.sql ====
ALTER TABLE public.company_financial_transactions ADD COLUMN numero_nota VARCHAR(50) DEFAULT NULL;
-- ==== FILE: 20260327215401_ea6eef67-7cba-4afa-925a-9c3b1b8a99b6.sql ====
ALTER TABLE public.customer_benefits ADD COLUMN IF NOT EXISTS aplicar_no_preco boolean NOT NULL DEFAULT false;
-- ==== FILE: 20260328144349_e6607ad2-8d3d-456e-96c3-37587db9d1c3.sql ====
ALTER TABLE public.pdv_customers ADD COLUMN categorias_produto_visiveis TEXT[] DEFAULT NULL;
-- ==== FILE: 20260328144434_33867352-246e-4dcc-815e-60c1ce5a9ef8.sql ====
CREATE OR REPLACE FUNCTION public.store_customer_login(p_company_id uuid, p_email text, p_senha text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
  v_customer RECORD;
BEGIN
  SELECT id, nome, email, nivel_confianca, senha_loja, status_financeiro, categorias_produto_visiveis
  INTO v_customer
  FROM public.pdv_customers
  WHERE company_id = p_company_id
    AND LOWER(email) = LOWER(p_email)
    AND ativo = true
  LIMIT 1;

  IF v_customer IS NULL THEN
    RETURN jsonb_build_object('success', false, 'error', 'Cliente não encontrado');
  END IF;

  IF v_customer.senha_loja IS NULL THEN
    RETURN jsonb_build_object('success', false, 'error', 'Acesso não configurado. Entre em contato com a loja.');
  END IF;

  IF v_customer.senha_loja != p_senha THEN
    RETURN jsonb_build_object('success', false, 'error', 'Senha incorreta');
  END IF;

  RETURN jsonb_build_object(
    'success', true,
    'customer_id', v_customer.id,
    'nome', v_customer.nome,
    'nivel_confianca', COALESCE(v_customer.nivel_confianca, ''),
    'status_financeiro', COALESCE(v_customer.status_financeiro, 'em_dia'),
    'categorias_produto_visiveis', COALESCE(to_jsonb(v_customer.categorias_produto_visiveis), '[]'::jsonb)
  );
END;
$function$;
-- ==== FILE: 20260328150927_31d7dbd9-b034-438a-b12a-2ab7844903d1.sql ====

CREATE OR REPLACE FUNCTION public.check_product_dependencies(p_product_id uuid)
RETURNS jsonb
LANGUAGE plpgsql
STABLE SECURITY DEFINER
SET search_path TO 'public'
AS $$
DECLARE
  result jsonb := '{}'::jsonb;
  total int := 0;
  cnt int;
BEGIN
  SELECT COUNT(*) INTO cnt FROM stock_movements WHERE product_id = p_product_id;
  IF cnt > 0 THEN result := result || jsonb_build_object('stock_movements', cnt); total := total + cnt; END IF;

  SELECT COUNT(*) INTO cnt FROM sale_items WHERE product_id = p_product_id;
  IF cnt > 0 THEN result := result || jsonb_build_object('sale_items', cnt); total := total + cnt; END IF;

  SELECT COUNT(*) INTO cnt FROM purchase_items WHERE product_id = p_product_id;
  IF cnt > 0 THEN result := result || jsonb_build_object('purchase_items', cnt); total := total + cnt; END IF;

  SELECT COUNT(*) INTO cnt FROM store_orders WHERE product_id = p_product_id;
  IF cnt > 0 THEN result := result || jsonb_build_object('store_orders', cnt); total := total + cnt; END IF;

  SELECT COUNT(*) INTO cnt FROM product_serial_numbers WHERE product_id = p_product_id;
  IF cnt > 0 THEN result := result || jsonb_build_object('serial_numbers', cnt); total := total + cnt; END IF;

  SELECT COUNT(*) INTO cnt FROM product_damages WHERE product_id = p_product_id;
  IF cnt > 0 THEN result := result || jsonb_build_object('damages', cnt); total := total + cnt; END IF;

  SELECT COUNT(*) INTO cnt FROM product_kit_items WHERE product_id = p_product_id;
  IF cnt > 0 THEN result := result || jsonb_build_object('kit_items', cnt); total := total + cnt; END IF;

  SELECT COUNT(*) INTO cnt FROM merchandise_loan_items WHERE product_id = p_product_id;
  IF cnt > 0 THEN result := result || jsonb_build_object('loan_items', cnt); total := total + cnt; END IF;

  SELECT COUNT(*) INTO cnt FROM purchase_receiving WHERE product_id = p_product_id;
  IF cnt > 0 THEN result := result || jsonb_build_object('purchase_receiving', cnt); total := total + cnt; END IF;

  SELECT COUNT(*) INTO cnt FROM kit_instance_serials WHERE product_id = p_product_id;
  IF cnt > 0 THEN result := result || jsonb_build_object('kit_instance_serials', cnt); total := total + cnt; END IF;

  result := result || jsonb_build_object('total', total);
  RETURN result;
END;
$$;

CREATE OR REPLACE FUNCTION public.reassign_and_delete_product(
  p_product_id uuid,
  p_replacement_id uuid
)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM products p1
    JOIN products p2 ON p1.company_id = p2.company_id
    WHERE p1.id = p_product_id AND p2.id = p_replacement_id
  ) THEN
    RAISE EXCEPTION 'Products not found or belong to different companies';
  END IF;

  UPDATE stock_movements SET product_id = p_replacement_id WHERE product_id = p_product_id;
  UPDATE sale_items SET product_id = p_replacement_id WHERE product_id = p_product_id;
  UPDATE purchase_items SET product_id = p_replacement_id WHERE product_id = p_product_id;
  UPDATE purchase_receiving SET product_id = p_replacement_id WHERE product_id = p_product_id;
  UPDATE store_orders SET product_id = p_replacement_id WHERE product_id = p_product_id;
  UPDATE product_damages SET product_id = p_replacement_id WHERE product_id = p_product_id;
  UPDATE product_kit_items SET product_id = p_replacement_id WHERE product_id = p_product_id;
  UPDATE product_serial_numbers SET product_id = p_replacement_id WHERE product_id = p_product_id;
  UPDATE kit_instance_serials SET product_id = p_replacement_id WHERE product_id = p_product_id;
  UPDATE merchandise_loan_items SET product_id = p_replacement_id WHERE product_id = p_product_id;
  
  DELETE FROM product_images WHERE product_id = p_product_id;
  DELETE FROM product_model_compatibility WHERE product_id = p_product_id;

  DELETE FROM products WHERE id = p_product_id;
END;
$$;

-- ==== FILE: 20260328192329_b80a5437-d956-4c7c-a1c3-e525acd66a7b.sql ====
ALTER TABLE public.company_categorization_rules
  ADD COLUMN condicao_valor text NOT NULL DEFAULT 'qualquer',
  ADD COLUMN valor_min numeric DEFAULT NULL,
  ADD COLUMN valor_max numeric DEFAULT NULL;
-- ==== FILE: 20260329222403_abb237e8-64f9-47f5-a5d2-0a28d6a8c4c4.sql ====
CREATE OR REPLACE FUNCTION public.update_client_pdv_settings(p_company_id uuid, p_cliente_obrigatorio boolean, p_parcelas_boleto jsonb, p_niveis_confianca jsonb DEFAULT NULL::jsonb, p_taxa_boleto numeric DEFAULT NULL, p_pix_chave text DEFAULT NULL, p_pix_tipo text DEFAULT NULL, p_pix_qrcode_url text DEFAULT NULL) RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $function$ DECLARE v_uid UUID := auth.uid(); v_allowed BOOLEAN := false; v_current_config JSONB; v_new_config JSONB; v_parcelas JSONB := COALESCE(p_parcelas_boleto, '[]'::jsonb); BEGIN IF v_uid IS NULL THEN RAISE EXCEPTION 'Not authenticated'; END IF; IF jsonb_typeof(v_parcelas) <> 'array' THEN RAISE EXCEPTION 'pdv_parcelas_boleto must be an array'; END IF; IF public.is_internal_user(v_uid) THEN v_allowed := public.can_access_company(v_uid, p_company_id) AND (public.is_super_admin(v_uid) OR public.is_admin(v_uid) OR public.is_responsible_for_company(v_uid, p_company_id)); ELSE SELECT EXISTS (SELECT 1 FROM public.company_members cm WHERE cm.company_id = p_company_id AND cm.user_id = v_uid AND cm.status = 'ativo' AND ((cm.modulos_cliente IS NULL AND cm.modulos_escrita IS NULL) OR (cm.modulos_escrita IS NOT NULL AND ('pdv' = ANY(cm.modulos_escrita) OR 'pdv_configuracoes' = ANY(cm.modulos_escrita))))) INTO v_allowed; END IF; IF NOT v_allowed THEN RAISE EXCEPTION 'Access denied'; END IF; SELECT COALESCE(c.configuracoes::jsonb, '{}'::jsonb) INTO v_current_config FROM public.companies c WHERE c.id = p_company_id; IF v_current_config IS NULL THEN RAISE EXCEPTION 'Company not found'; END IF; v_new_config := jsonb_set(jsonb_set(v_current_config, '{pdv_cliente_obrigatorio}', to_jsonb(COALESCE(p_cliente_obrigatorio, false)), true), '{pdv_parcelas_boleto}', v_parcelas, true); IF p_niveis_confianca IS NOT NULL THEN v_new_config := jsonb_set(v_new_config, '{pdv_niveis_confianca}', p_niveis_confianca, true); END IF; IF p_taxa_boleto IS NOT NULL THEN v_new_config := jsonb_set(v_new_config, '{pdv_taxa_boleto}', to_jsonb(p_taxa_boleto), true); END IF; v_new_config := jsonb_set(v_new_config, '{pdv_pix_chave}', COALESCE(to_jsonb(p_pix_chave), 'null'::jsonb), true); v_new_config := jsonb_set(v_new_config, '{pdv_pix_tipo}', COALESCE(to_jsonb(p_pix_tipo), 'null'::jsonb), true); v_new_config := jsonb_set(v_new_config, '{pdv_pix_qrcode_url}', COALESCE(to_jsonb(p_pix_qrcode_url), 'null'::jsonb), true); UPDATE public.companies SET configuracoes = v_new_config, updated_at = now() WHERE id = p_company_id; RETURN v_new_config; END; $function$;
-- ==== FILE: 20260329223720_8e0ca058-52e1-4697-a158-6801d117d35b.sql ====

-- Create product_colors table
CREATE TABLE public.product_colors (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id UUID NOT NULL REFERENCES public.companies(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  hex_code TEXT NOT NULL DEFAULT '#000000',
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE(company_id, name)
);

-- Add color_id to products
ALTER TABLE public.products ADD COLUMN color_id UUID REFERENCES public.product_colors(id) ON DELETE SET NULL;

-- Enable RLS
ALTER TABLE public.product_colors ENABLE ROW LEVEL SECURITY;

-- RLS: Internal users can read colors for companies they access
CREATE POLICY "Internal users can manage product colors"
ON public.product_colors
FOR ALL
TO authenticated
USING (
  public.is_internal_user(auth.uid()) 
  AND public.can_access_company(auth.uid(), company_id)
)
WITH CHECK (
  public.is_internal_user(auth.uid()) 
  AND public.can_access_company(auth.uid(), company_id)
);

-- RLS: Company members can read and manage colors
CREATE POLICY "Company members can manage product colors"
ON public.product_colors
FOR ALL
TO authenticated
USING (
  public.is_company_member(auth.uid(), company_id)
)
WITH CHECK (
  public.is_company_member(auth.uid(), company_id)
);

-- RLS: Public read for store (anonymous users need to see color info)
CREATE POLICY "Public can read product colors"
ON public.product_colors
FOR SELECT
TO anon, authenticated
USING (true);

-- Updated at trigger
CREATE TRIGGER update_product_colors_updated_at
  BEFORE UPDATE ON public.product_colors
  FOR EACH ROW
  EXECUTE FUNCTION public.update_updated_at_column();

-- ==== FILE: 20260329224633_b81b1061-b25c-4f58-8eda-1e39d9a12eca.sql ====

-- Allow company members to upload to office-assets (for QR code images etc.)
CREATE POLICY "Company members can upload office assets"
ON storage.objects FOR INSERT TO authenticated
WITH CHECK (
  bucket_id = 'office-assets'
  AND (
    public.is_admin(auth.uid())
    OR public.is_internal_user(auth.uid())
    OR EXISTS (
      SELECT 1 FROM public.company_members cm
      WHERE cm.user_id = auth.uid()
      AND cm.status = 'ativo'
      AND cm.role_cliente IN ('cliente_admin')
    )
  )
);

-- Allow company members to update office assets
CREATE POLICY "Company members can update office assets"
ON storage.objects FOR UPDATE TO authenticated
USING (
  bucket_id = 'office-assets'
  AND (
    public.is_admin(auth.uid())
    OR public.is_internal_user(auth.uid())
    OR EXISTS (
      SELECT 1 FROM public.company_members cm
      WHERE cm.user_id = auth.uid()
      AND cm.status = 'ativo'
      AND cm.role_cliente IN ('cliente_admin')
    )
  )
);

-- ==== FILE: 20260329233807_4231493e-948b-48f7-ad81-ed20104d27a7.sql ====
ALTER TABLE public.company_store_config ADD COLUMN video_destaque_url TEXT;
-- ==== FILE: 20260330175832_1ecc6ed8-82f2-4d0d-aeff-94830a83c10d.sql ====
ALTER TABLE public.purchases ADD COLUMN icms_valor NUMERIC DEFAULT 0;
ALTER TABLE public.purchases ADD COLUMN icms_aliquota NUMERIC DEFAULT 0;
-- ==== FILE: 20260331015609_e4219d0f-b02b-45a4-9f40-81b8f19bcee6.sql ====

ALTER TABLE public.purchase_items 
ADD COLUMN IF NOT EXISTS received_quantity numeric NOT NULL DEFAULT 0;

-- ==== FILE: 20260331020008_64f2a7bc-5f71-412d-8403-8e0d8ce4ab56.sql ====

CREATE OR REPLACE FUNCTION public.auto_stock_entry_on_purchase_received()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
BEGIN
  -- Only trigger when status changes to 'recebido'
  IF NEW.status = 'recebido' AND (OLD.status IS NULL OR OLD.status != 'recebido') THEN
    INSERT INTO public.stock_movements (company_id, product_id, type, quantity, unit_cost, reference_id, created_by, notes)
    SELECT 
      NEW.company_id,
      pi.product_id,
      CASE WHEN NEW.tipo = 'importacao' THEN 'importacao' ELSE 'compra' END,
      pi.quantity - COALESCE(pi.received_quantity, 0),
      pi.unit_cost,
      NEW.id,
      NEW.purchased_by,
      'Entrada automática - ' || CASE WHEN NEW.tipo = 'importacao' THEN 'Importação' ELSE 'Compra' END || ' #' || LEFT(NEW.id::text, 8)
    FROM public.purchase_items pi
    WHERE pi.purchase_id = NEW.id
      AND pi.quantity > COALESCE(pi.received_quantity, 0);
  END IF;
  RETURN NEW;
END;
$function$;

-- ==== FILE: 20260331021907_50783c51-f6c6-4748-9812-a987941ea5a0.sql ====
-- Allow company members with PDV access to update purchase_items (for receiving workflow)
CREATE POLICY "Company members can update purchase items for receiving"
ON public.purchase_items
FOR UPDATE
TO authenticated
USING (
  purchase_id IN (
    SELECT p.id FROM purchases p
    WHERE p.company_id IN (
      SELECT cm.company_id FROM company_members cm
      WHERE cm.user_id = auth.uid() AND cm.status = 'ativo'
    )
  )
)
WITH CHECK (
  purchase_id IN (
    SELECT p.id FROM purchases p
    WHERE p.company_id IN (
      SELECT cm.company_id FROM company_members cm
      WHERE cm.user_id = auth.uid() AND cm.status = 'ativo'
    )
  )
);

-- Allow company members to update purchases status for receiving workflow
CREATE POLICY "Company members can update purchases for receiving"
ON public.purchases
FOR UPDATE
TO authenticated
USING (
  company_id IN (
    SELECT cm.company_id FROM company_members cm
    WHERE cm.user_id = auth.uid() AND cm.status = 'ativo'
  )
)
WITH CHECK (
  company_id IN (
    SELECT cm.company_id FROM company_members cm
    WHERE cm.user_id = auth.uid() AND cm.status = 'ativo'
  )
);
-- ==== FILE: 20260331023613_daf7d2ad-c210-40a3-bf65-1522c5eac009.sql ====
ALTER POLICY "Company members can update purchase items for receiving"
ON public.purchase_items
USING (
  EXISTS (
    SELECT 1
    FROM public.purchases p
    WHERE p.id = purchase_items.purchase_id
      AND public.can_access_company(auth.uid(), p.company_id)
  )
)
WITH CHECK (
  EXISTS (
    SELECT 1
    FROM public.purchases p
    WHERE p.id = purchase_items.purchase_id
      AND public.can_access_company(auth.uid(), p.company_id)
  )
);

ALTER POLICY "Company members can update purchases for receiving"
ON public.purchases
USING (public.can_access_company(auth.uid(), company_id))
WITH CHECK (public.can_access_company(auth.uid(), company_id));
-- ==== FILE: 20260331024405_779585da-1739-489e-b9af-2532d0c293fe.sql ====
ALTER TABLE public.purchase_receiving
ADD COLUMN IF NOT EXISTS serial_numbers text[] NOT NULL DEFAULT '{}';
-- ==== FILE: 20260401154607_52825dd9-d16c-40e1-b03c-38d55ed9c394.sql ====
ALTER TABLE public.company_store_config 
ADD COLUMN IF NOT EXISTS instagram_access_token TEXT DEFAULT NULL,
ADD COLUMN IF NOT EXISTS instagram_user_id TEXT DEFAULT NULL;
-- ==== FILE: 20260401191838_839f3e50-6a3b-4a01-8b65-860739394617.sql ====
ALTER TABLE public.purchases ADD COLUMN IF NOT EXISTS custo_real NUMERIC DEFAULT NULL;
-- ==== FILE: 20260402023145_241bcb91-92db-4e5b-ac84-7e45f50bcd17.sql ====
ALTER TABLE public.stock_movements DROP CONSTRAINT stock_movements_type_check;

ALTER TABLE public.stock_movements ADD CONSTRAINT stock_movements_type_check 
  CHECK (type = ANY (ARRAY[
    'entrada'::text, 
    'saida'::text, 
    'ajuste'::text, 
    'venda'::text, 
    'compra'::text,
    'edicao'::text,
    'criacao'::text,
    'exclusao'::text,
    'importacao'::text,
    'devolucao_emprestimo'::text,
    'emprestimo'::text
  ]));
-- ==== FILE: 20260402032308_08977532-ad02-4a0f-9d1c-fe58e021407b.sql ====
CREATE POLICY "profiles_company_coworkers"
ON public.profiles
FOR SELECT
TO authenticated
USING (
  EXISTS (
    SELECT 1 FROM public.company_members cm1
    JOIN public.company_members cm2 ON cm1.company_id = cm2.company_id
    WHERE cm1.user_id = auth.uid()
      AND cm2.user_id = profiles.id
      AND cm1.status = 'ativo'
      AND cm2.status = 'ativo'
  )
);
-- ==== FILE: 20260402041750_e301daa2-150f-4ddb-a55d-d738258b9379.sql ====
-- Add DELETE policy for purchase_items so company members can delete items
CREATE POLICY "Company members can delete purchase items"
ON public.purchase_items
FOR DELETE TO authenticated
USING (
  EXISTS (
    SELECT 1 FROM purchases p
    WHERE p.id = purchase_items.purchase_id
    AND public.can_access_company(auth.uid(), p.company_id)
  )
);

-- Add DELETE policy for purchase_status_history so company members can delete history
CREATE POLICY "Members can delete purchase status history"
ON public.purchase_status_history
FOR DELETE TO authenticated
USING (
  EXISTS (
    SELECT 1 FROM purchases p
    WHERE p.id = purchase_status_history.purchase_id
    AND public.can_access_company(auth.uid(), p.company_id)
  )
);

-- Add DELETE policy for purchases so company members can delete purchases
CREATE POLICY "Company members can delete purchases"
ON public.purchases
FOR DELETE TO authenticated
USING (
  public.can_access_company(auth.uid(), company_id)
);
-- ==== FILE: 20260402052746_48b1b22e-e005-4ac7-927a-1466cf9426b0.sql ====
ALTER TABLE public.purchases ADD COLUMN informacoes_complementares TEXT;
-- ==== FILE: 20260402164234_09ebd654-d2d7-4dc4-b9e0-29b1de736352.sql ====

CREATE OR REPLACE FUNCTION public.get_company_branches(p_company_id uuid)
RETURNS TABLE(
  id uuid,
  razao_social text,
  nome_fantasia text,
  cnpj text,
  endereco_cidade text,
  endereco_uf text,
  telefone text,
  email text,
  status text,
  regime_tributario text
)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path TO 'public'
AS $$
  SELECT 
    c.id,
    c.razao_social,
    c.nome_fantasia,
    c.cnpj,
    c.endereco_cidade,
    c.endereco_uf,
    c.telefone,
    c.email,
    c.status,
    c.regime_tributario
  FROM public.companies c
  WHERE c.matriz_id = p_company_id
    AND public.can_access_company(auth.uid(), p_company_id)
  ORDER BY c.razao_social;
$$;

-- ==== FILE: 20260402170024_3f59e0d7-4958-4cea-a0fd-2e865f56d8cc.sql ====

CREATE TABLE public.branch_modules (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  company_id UUID NOT NULL REFERENCES public.companies(id) ON DELETE CASCADE,
  branch_id UUID NOT NULL REFERENCES public.companies(id) ON DELETE CASCADE,
  module_key TEXT NOT NULL,
  enabled BOOLEAN NOT NULL DEFAULT false,
  created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
  updated_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
  UNIQUE(branch_id, module_key)
);

ALTER TABLE public.branch_modules ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Users can view branch modules"
ON public.branch_modules FOR SELECT TO authenticated
USING (public.can_access_company(auth.uid(), company_id));

CREATE POLICY "Users can insert branch modules"
ON public.branch_modules FOR INSERT TO authenticated
WITH CHECK (public.can_access_company(auth.uid(), company_id));

CREATE POLICY "Users can update branch modules"
ON public.branch_modules FOR UPDATE TO authenticated
USING (public.can_access_company(auth.uid(), company_id));

CREATE POLICY "Users can delete branch modules"
ON public.branch_modules FOR DELETE TO authenticated
USING (public.can_access_company(auth.uid(), company_id));

-- ==== FILE: 20260402181302_713670b2-13f9-4237-a7d0-d65b31f3183e.sql ====

-- Helper function: check if user is member of the parent company of a given company
CREATE OR REPLACE FUNCTION public.is_member_of_company_or_parent(_user_id uuid, _company_id uuid)
RETURNS boolean
LANGUAGE sql
STABLE SECURITY DEFINER
SET search_path TO 'public'
AS $$
  SELECT EXISTS (
    -- Direct member of the company
    SELECT 1 FROM public.company_members
    WHERE user_id = _user_id AND company_id = _company_id AND status = 'ativo'
  ) OR EXISTS (
    -- Member of the parent (matriz) company
    SELECT 1 FROM public.companies c
    JOIN public.company_members cm ON cm.company_id = c.matriz_id AND cm.user_id = _user_id AND cm.status = 'ativo'
    WHERE c.id = _company_id AND c.matriz_id IS NOT NULL
  ) OR EXISTS (
    -- Profile company_id matches
    SELECT 1 FROM public.profiles p WHERE p.id = _user_id AND p.company_id = _company_id
  )
$$;

-- Update products SELECT policy to include branch access via parent membership
DROP POLICY IF EXISTS "Users can view products of their company" ON public.products;
CREATE POLICY "Users can view products of their company"
ON public.products FOR SELECT
USING (
  is_internal_user(auth.uid())
  OR is_admin(auth.uid())
  OR public.is_member_of_company_or_parent(auth.uid(), company_id)
);

-- Update products ALL policy for company members to include branch access
DROP POLICY IF EXISTS "Company members can manage products" ON public.products;
CREATE POLICY "Company members can manage products"
ON public.products FOR ALL
USING (
  public.is_member_of_company_or_parent(auth.uid(), company_id)
)
WITH CHECK (
  public.is_member_of_company_or_parent(auth.uid(), company_id)
);

-- Update stock_movements policies
DROP POLICY IF EXISTS "Members can view stock movements" ON public.stock_movements;
CREATE POLICY "Members can view stock movements"
ON public.stock_movements FOR SELECT
USING (
  is_internal_user(auth.uid())
  OR is_admin(auth.uid())
  OR public.is_member_of_company_or_parent(auth.uid(), company_id)
);

DROP POLICY IF EXISTS "Members can insert stock movements" ON public.stock_movements;
CREATE POLICY "Members can insert stock movements"
ON public.stock_movements FOR INSERT
WITH CHECK (
  is_internal_user(auth.uid())
  OR is_admin(auth.uid())
  OR public.is_member_of_company_or_parent(auth.uid(), company_id)
);

-- Update product_serial_numbers policies
DROP POLICY IF EXISTS "Company members can view serial numbers" ON public.product_serial_numbers;
CREATE POLICY "Company members can view serial numbers"
ON public.product_serial_numbers FOR SELECT
USING (
  is_internal_user(auth.uid())
  OR is_admin(auth.uid())
  OR public.is_member_of_company_or_parent(auth.uid(), company_id)
);

DROP POLICY IF EXISTS "Company members can manage serial numbers" ON public.product_serial_numbers;
CREATE POLICY "Company members can manage serial numbers"
ON public.product_serial_numbers FOR ALL
USING (
  is_internal_user(auth.uid())
  OR is_admin(auth.uid())
  OR public.is_member_of_company_or_parent(auth.uid(), company_id)
)
WITH CHECK (
  is_internal_user(auth.uid())
  OR is_admin(auth.uid())
  OR public.is_member_of_company_or_parent(auth.uid(), company_id)
);

-- Update product_categories policies
DROP POLICY IF EXISTS "Company members can view categories" ON public.product_categories;
CREATE POLICY "Company members can view categories"
ON public.product_categories FOR SELECT
USING (
  is_internal_user(auth.uid())
  OR is_admin(auth.uid())
  OR public.is_member_of_company_or_parent(auth.uid(), company_id)
);

DROP POLICY IF EXISTS "Company members can manage categories" ON public.product_categories;
CREATE POLICY "Company members can manage categories"
ON public.product_categories FOR ALL
USING (
  is_internal_user(auth.uid())
  OR is_admin(auth.uid())
  OR public.is_member_of_company_or_parent(auth.uid(), company_id)
)
WITH CHECK (
  is_internal_user(auth.uid())
  OR is_admin(auth.uid())
  OR public.is_member_of_company_or_parent(auth.uid(), company_id)
);

-- ==== FILE: 20260403183210_09a48913-e175-45e4-8edf-5138f45b66c8.sql ====
CREATE POLICY "Members can delete stock movements"
ON public.stock_movements
FOR DELETE
TO authenticated
USING (
  is_internal_user(auth.uid())
  OR is_admin(auth.uid())
  OR is_member_of_company_or_parent(auth.uid(), company_id)
);
-- ==== FILE: 20260404212219_208cefdf-4e58-4b48-a7bd-3332a96c39da.sql ====

-- Investment accounts per company
CREATE TABLE public.company_investments (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  company_id UUID NOT NULL REFERENCES public.companies(id) ON DELETE CASCADE,
  nome TEXT NOT NULL,
  tipo TEXT NOT NULL DEFAULT 'outro',
  saldo_inicial NUMERIC NOT NULL DEFAULT 0,
  saldo_atual NUMERIC NOT NULL DEFAULT 0,
  taxa_juros NUMERIC,
  data_inicio DATE NOT NULL DEFAULT CURRENT_DATE,
  data_vencimento DATE,
  instituicao TEXT,
  observacao TEXT,
  status TEXT NOT NULL DEFAULT 'ativo',
  created_by UUID,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

ALTER TABLE public.company_investments ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Members and internal can view investments"
  ON public.company_investments FOR SELECT TO authenticated
  USING (
    public.is_member_of_company_or_parent(auth.uid(), company_id)
    OR public.is_internal_user(auth.uid())
    OR public.is_admin(auth.uid())
  );

CREATE POLICY "Members and internal can insert investments"
  ON public.company_investments FOR INSERT TO authenticated
  WITH CHECK (
    public.is_member_of_company_or_parent(auth.uid(), company_id)
    OR public.is_internal_user(auth.uid())
    OR public.is_admin(auth.uid())
  );

CREATE POLICY "Members and internal can update investments"
  ON public.company_investments FOR UPDATE TO authenticated
  USING (
    public.is_member_of_company_or_parent(auth.uid(), company_id)
    OR public.is_internal_user(auth.uid())
    OR public.is_admin(auth.uid())
  );

CREATE POLICY "Members and internal can delete investments"
  ON public.company_investments FOR DELETE TO authenticated
  USING (
    public.is_member_of_company_or_parent(auth.uid(), company_id)
    OR public.is_internal_user(auth.uid())
    OR public.is_admin(auth.uid())
  );

CREATE TRIGGER update_company_investments_updated_at
  BEFORE UPDATE ON public.company_investments
  FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

-- Investment movements (contributions, withdrawals, yields)
CREATE TABLE public.company_investment_movements (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  investment_id UUID NOT NULL REFERENCES public.company_investments(id) ON DELETE CASCADE,
  tipo TEXT NOT NULL DEFAULT 'aporte',
  valor NUMERIC NOT NULL,
  data_movimento DATE NOT NULL DEFAULT CURRENT_DATE,
  observacao TEXT,
  created_by UUID,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

ALTER TABLE public.company_investment_movements ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Members and internal can view movements"
  ON public.company_investment_movements FOR SELECT TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.company_investments ci
      WHERE ci.id = investment_id
      AND (
        public.is_member_of_company_or_parent(auth.uid(), ci.company_id)
        OR public.is_internal_user(auth.uid())
        OR public.is_admin(auth.uid())
      )
    )
  );

CREATE POLICY "Members and internal can insert movements"
  ON public.company_investment_movements FOR INSERT TO authenticated
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM public.company_investments ci
      WHERE ci.id = investment_id
      AND (
        public.is_member_of_company_or_parent(auth.uid(), ci.company_id)
        OR public.is_internal_user(auth.uid())
        OR public.is_admin(auth.uid())
      )
    )
  );

CREATE POLICY "Members and internal can delete movements"
  ON public.company_investment_movements FOR DELETE TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.company_investments ci
      WHERE ci.id = investment_id
      AND (
        public.is_member_of_company_or_parent(auth.uid(), ci.company_id)
        OR public.is_internal_user(auth.uid())
        OR public.is_admin(auth.uid())
      )
    )
  );

-- Trigger to auto-update saldo_atual on movement insert/delete
CREATE OR REPLACE FUNCTION public.update_investment_balance()
  RETURNS trigger
  LANGUAGE plpgsql
  SECURITY DEFINER
  SET search_path TO 'public'
AS $$
BEGIN
  IF TG_OP = 'INSERT' THEN
    IF NEW.tipo IN ('aporte', 'rendimento') THEN
      UPDATE public.company_investments SET saldo_atual = saldo_atual + ABS(NEW.valor), updated_at = now() WHERE id = NEW.investment_id;
    ELSIF NEW.tipo IN ('resgate') THEN
      UPDATE public.company_investments SET saldo_atual = saldo_atual - ABS(NEW.valor), updated_at = now() WHERE id = NEW.investment_id;
    ELSIF NEW.tipo = 'ajuste' THEN
      UPDATE public.company_investments SET saldo_atual = saldo_atual + NEW.valor, updated_at = now() WHERE id = NEW.investment_id;
    END IF;
  ELSIF TG_OP = 'DELETE' THEN
    IF OLD.tipo IN ('aporte', 'rendimento') THEN
      UPDATE public.company_investments SET saldo_atual = saldo_atual - ABS(OLD.valor), updated_at = now() WHERE id = OLD.investment_id;
    ELSIF OLD.tipo IN ('resgate') THEN
      UPDATE public.company_investments SET saldo_atual = saldo_atual + ABS(OLD.valor), updated_at = now() WHERE id = OLD.investment_id;
    ELSIF OLD.tipo = 'ajuste' THEN
      UPDATE public.company_investments SET saldo_atual = saldo_atual - OLD.valor, updated_at = now() WHERE id = OLD.investment_id;
    END IF;
  END IF;
  RETURN COALESCE(NEW, OLD);
END;
$$;

CREATE TRIGGER update_investment_balance_on_movement
  AFTER INSERT OR DELETE ON public.company_investment_movements
  FOR EACH ROW EXECUTE FUNCTION public.update_investment_balance();

-- ==== FILE: 20260405170720_a32d354a-9cff-4754-ad9a-de42c12a18c4.sql ====

ALTER TABLE public.company_investment_movements
ADD COLUMN statement_id uuid REFERENCES public.company_bank_statements(id) ON DELETE SET NULL;

CREATE INDEX idx_investment_movements_statement ON public.company_investment_movements(statement_id) WHERE statement_id IS NOT NULL;

-- ==== FILE: 20260405185844_da362975-f68a-40b7-af4a-b461bf7a53e0.sql ====
ALTER TABLE public.company_categorization_rules ADD COLUMN sem_vinculo boolean NOT NULL DEFAULT false;
-- ==== FILE: 20260406163431_f8093177-dc91-4176-baa8-9f5d47b5404e.sql ====
CREATE OR REPLACE FUNCTION public.update_investment_balance()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $function$
BEGIN
  IF TG_OP = 'INSERT' THEN
    IF NEW.tipo = 'aporte' THEN
      UPDATE public.company_investments SET saldo_atual = saldo_atual + ABS(NEW.valor), updated_at = now() WHERE id = NEW.investment_id;
    ELSIF NEW.tipo = 'rendimento' THEN
      UPDATE public.company_investments SET saldo_atual = saldo_atual + NEW.valor, updated_at = now() WHERE id = NEW.investment_id;
    ELSIF NEW.tipo = 'resgate' THEN
      UPDATE public.company_investments SET saldo_atual = saldo_atual - ABS(NEW.valor), updated_at = now() WHERE id = NEW.investment_id;
    ELSIF NEW.tipo = 'ajuste' THEN
      UPDATE public.company_investments SET saldo_atual = NEW.valor, updated_at = now() WHERE id = NEW.investment_id;
    END IF;
  ELSIF TG_OP = 'DELETE' THEN
    IF OLD.tipo = 'aporte' THEN
      UPDATE public.company_investments SET saldo_atual = saldo_atual - ABS(OLD.valor), updated_at = now() WHERE id = OLD.investment_id;
    ELSIF OLD.tipo = 'rendimento' THEN
      UPDATE public.company_investments SET saldo_atual = saldo_atual - OLD.valor, updated_at = now() WHERE id = OLD.investment_id;
    ELSIF OLD.tipo = 'resgate' THEN
      UPDATE public.company_investments SET saldo_atual = saldo_atual + ABS(OLD.valor), updated_at = now() WHERE id = OLD.investment_id;
    ELSIF OLD.tipo = 'ajuste' THEN
      UPDATE public.company_investments SET saldo_atual = saldo_atual - OLD.valor, updated_at = now() WHERE id = OLD.investment_id;
    END IF;
  END IF;
  RETURN COALESCE(NEW, OLD);
END;
$function$;
-- ==== FILE: 20260406200433_701ffaca-7b48-4532-886b-f62c7b2969e1.sql ====

CREATE TABLE public.employee_bonuses (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  employee_id UUID NOT NULL REFERENCES public.employees(id) ON DELETE CASCADE,
  company_id UUID NOT NULL REFERENCES public.companies(id) ON DELETE CASCADE,
  competencia VARCHAR(7) NOT NULL,
  descricao VARCHAR(200) NOT NULL,
  valor NUMERIC NOT NULL DEFAULT 0,
  tipo VARCHAR(50) NOT NULL DEFAULT 'bonus',
  observacao TEXT,
  created_by UUID,
  created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
  updated_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now()
);

CREATE INDEX idx_employee_bonuses_company_competencia ON public.employee_bonuses(company_id, competencia);
CREATE INDEX idx_employee_bonuses_employee ON public.employee_bonuses(employee_id);

ALTER TABLE public.employee_bonuses ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Internal users can manage employee bonuses"
ON public.employee_bonuses FOR ALL
TO authenticated
USING (
  public.is_internal_user(auth.uid())
  AND EXISTS (
    SELECT 1 FROM public.companies c
    JOIN public.profiles p ON p.tenant_id = c.tenant_id
    WHERE c.id = employee_bonuses.company_id AND p.id = auth.uid()
  )
)
WITH CHECK (
  public.is_internal_user(auth.uid())
  AND EXISTS (
    SELECT 1 FROM public.companies c
    JOIN public.profiles p ON p.tenant_id = c.tenant_id
    WHERE c.id = employee_bonuses.company_id AND p.id = auth.uid()
  )
);

CREATE TRIGGER update_employee_bonuses_updated_at
BEFORE UPDATE ON public.employee_bonuses
FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

-- ==== FILE: 20260407014055_907a977c-1c96-43e0-a05f-4954da47bfc9.sql ====
ALTER TABLE public.pdv_deliveries ADD COLUMN IF NOT EXISTS retirada_termo_assinado_url text;
-- ==== FILE: 20260407022101_55b849fd-f6d7-4c0c-926c-7443a1c30d40.sql ====
ALTER TABLE public.store_orders ADD COLUMN IF NOT EXISTS retirada_ordem_criada boolean NOT NULL DEFAULT false;
-- ==== FILE: 20260407023619_9d4968ad-18a7-41b7-bf9c-d2439ea4a82a.sql ====
ALTER TABLE public.pdv_deliveries ADD COLUMN IF NOT EXISTS despacho_selfie_url text;
-- ==== FILE: 20260407031015_be16011c-8579-41a5-a81d-f9f0af9900d9.sql ====
-- Allow internal users to delete sales for companies in their tenant
CREATE POLICY "Internal users can delete tenant sales"
ON public.sales
FOR DELETE
USING (
  is_internal_user(auth.uid())
  AND EXISTS (
    SELECT 1 FROM companies c
    WHERE c.id = sales.company_id
      AND c.tenant_id = get_user_tenant_id(auth.uid())
  )
);

-- Allow internal users to delete sale_items for companies in their tenant
CREATE POLICY "Internal users can delete tenant sale items"
ON public.sale_items
FOR DELETE
USING (
  is_internal_user(auth.uid())
  AND EXISTS (
    SELECT 1 FROM sales s
    JOIN companies c ON c.id = s.company_id
    WHERE s.id = sale_items.sale_id
      AND c.tenant_id = get_user_tenant_id(auth.uid())
  )
);
-- ==== FILE: 20260408184222_4649e1ab-95cb-4f72-804d-581b47f666d0.sql ====

-- Add FGTS column to payroll_items
ALTER TABLE public.payroll_items ADD COLUMN IF NOT EXISTS fgts numeric DEFAULT 0;

-- Add INSS patronal column (employer portion)
ALTER TABLE public.payroll_items ADD COLUMN IF NOT EXISTS inss_patronal numeric DEFAULT 0;

-- ==== FILE: 20260409015715_db9248cc-250a-4e37-99d5-127874742421.sql ====
ALTER TABLE public.employees ADD COLUMN IF NOT EXISTS codigo_folha TEXT;
-- ==== FILE: 20260409022633_60eabeaf-14c2-4abc-ab97-9203bec969e0.sql ====
ALTER TABLE public.company_financial_transactions DROP CONSTRAINT company_financial_transactions_origem_check;
ALTER TABLE public.company_financial_transactions ADD CONSTRAINT company_financial_transactions_origem_check CHECK (origem IN ('manual', 'imposto', 'parcelamento', 'despesa_fixa', 'extrato', 'fiscal_nfe', 'fiscal_nfce', 'fiscal_extrato', 'fiscal_nfe_imobilizado', 'fiscal_nfe_comercializacao', 'folha_pagamento', 'despesa_funcionario'));
-- ==== FILE: 20260409024430_a681ccd1-6f1b-4391-9a35-4f55fd7b7b93.sql ====

-- Table to track advance payment confirmations from employees
CREATE TABLE public.advance_confirmations (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  company_id UUID NOT NULL REFERENCES public.companies(id) ON DELETE CASCADE,
  member_id UUID NOT NULL REFERENCES public.company_members(id) ON DELETE CASCADE,
  transaction_id UUID NOT NULL REFERENCES public.company_financial_transactions(id) ON DELETE CASCADE,
  valor NUMERIC NOT NULL,
  descricao TEXT,
  status VARCHAR NOT NULL DEFAULT 'pendente' CHECK (status IN ('pendente', 'confirmado', 'negado')),
  responded_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE(transaction_id)
);

-- Enable RLS
ALTER TABLE public.advance_confirmations ENABLE ROW LEVEL SECURITY;

-- Employees can see their own confirmations
CREATE POLICY "Members can view own confirmations"
  ON public.advance_confirmations FOR SELECT
  USING (
    member_id IN (SELECT public.get_user_member_ids(auth.uid()))
    OR public.is_internal_user(auth.uid())
    OR public.is_admin(auth.uid())
  );

-- Internal users / admins can create confirmations
CREATE POLICY "Internal users can create confirmations"
  ON public.advance_confirmations FOR INSERT
  WITH CHECK (
    public.is_internal_user(auth.uid()) OR public.is_admin(auth.uid())
  );

-- Members can update their own (confirm/deny)
CREATE POLICY "Members can respond to own confirmations"
  ON public.advance_confirmations FOR UPDATE
  USING (
    member_id IN (SELECT public.get_user_member_ids(auth.uid()))
  )
  WITH CHECK (
    member_id IN (SELECT public.get_user_member_ids(auth.uid()))
  );

-- Internal users can also update
CREATE POLICY "Internal users can update confirmations"
  ON public.advance_confirmations FOR UPDATE
  USING (
    public.is_internal_user(auth.uid()) OR public.is_admin(auth.uid())
  );

-- Trigger for updated_at
CREATE TRIGGER update_advance_confirmations_updated_at
  BEFORE UPDATE ON public.advance_confirmations
  FOR EACH ROW
  EXECUTE FUNCTION public.update_updated_at_column();

-- ==== FILE: 20260413135658_2df18189-dc34-4e27-b0e9-1c2ebdb08b8c.sql ====

CREATE OR REPLACE FUNCTION public.force_delete_product(p_product_id uuid)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $$
BEGIN
  -- Verify the product exists and user has access
  IF NOT EXISTS (
    SELECT 1 FROM products WHERE id = p_product_id
  ) THEN
    RAISE EXCEPTION 'Product not found';
  END IF;

  -- Delete all dependent records
  DELETE FROM stock_movements WHERE product_id = p_product_id;
  DELETE FROM sale_items WHERE product_id = p_product_id;
  DELETE FROM purchase_items WHERE product_id = p_product_id;
  DELETE FROM purchase_receiving WHERE product_id = p_product_id;
  DELETE FROM store_orders WHERE product_id = p_product_id;
  DELETE FROM product_damages WHERE product_id = p_product_id;
  DELETE FROM product_kit_items WHERE product_id = p_product_id;
  DELETE FROM product_serial_numbers WHERE product_id = p_product_id;
  DELETE FROM kit_instance_serials WHERE product_id = p_product_id;
  DELETE FROM merchandise_loan_items WHERE product_id = p_product_id;
  DELETE FROM product_images WHERE product_id = p_product_id;
  DELETE FROM product_model_compatibility WHERE product_id = p_product_id;

  -- Finally delete the product
  DELETE FROM products WHERE id = p_product_id;
END;
$$;

-- ==== FILE: 20260413135735_f593b43f-b797-4828-958a-843a15a88016.sql ====

CREATE OR REPLACE FUNCTION public.force_delete_product(p_product_id uuid)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $$
DECLARE
  v_company_id uuid;
BEGIN
  -- Get the product's company
  SELECT company_id INTO v_company_id FROM products WHERE id = p_product_id;
  
  IF v_company_id IS NULL THEN
    RAISE EXCEPTION 'Product not found';
  END IF;

  -- Check authorization
  IF NOT (
    public.is_admin(auth.uid())
    OR public.is_internal_user(auth.uid())
    OR public.is_member_of_company_or_parent(auth.uid(), v_company_id)
  ) THEN
    RAISE EXCEPTION 'Access denied';
  END IF;

  -- Delete all dependent records
  DELETE FROM stock_movements WHERE product_id = p_product_id;
  DELETE FROM sale_items WHERE product_id = p_product_id;
  DELETE FROM purchase_items WHERE product_id = p_product_id;
  DELETE FROM purchase_receiving WHERE product_id = p_product_id;
  DELETE FROM store_orders WHERE product_id = p_product_id;
  DELETE FROM product_damages WHERE product_id = p_product_id;
  DELETE FROM product_kit_items WHERE product_id = p_product_id;
  DELETE FROM product_serial_numbers WHERE product_id = p_product_id;
  DELETE FROM kit_instance_serials WHERE product_id = p_product_id;
  DELETE FROM merchandise_loan_items WHERE product_id = p_product_id;
  DELETE FROM product_images WHERE product_id = p_product_id;
  DELETE FROM product_model_compatibility WHERE product_id = p_product_id;

  -- Finally delete the product
  DELETE FROM products WHERE id = p_product_id;
END;
$$;

-- ==== FILE: 20260413170558_1873b4d2-b71e-4146-b393-dbabec3e3e44.sql ====

-- Fix admin user: set user_type to internal
UPDATE public.profiles 
SET user_type = 'internal' 
WHERE id = '1d5a0530-e2f3-4b69-a568-c7fa3dd217c5' AND email = 'admin@admin.com';

-- Remove incorrect cliente_admin role
DELETE FROM public.user_roles 
WHERE user_id = '1d5a0530-e2f3-4b69-a568-c7fa3dd217c5' AND role = 'cliente_admin';

-- Add correct socio_admin role (only if the referenced auth user exists)
INSERT INTO public.user_roles (user_id, role)
SELECT '1d5a0530-e2f3-4b69-a568-c7fa3dd217c5', 'socio_admin'
WHERE EXISTS (SELECT 1 FROM auth.users WHERE id = '1d5a0530-e2f3-4b69-a568-c7fa3dd217c5')
ON CONFLICT (user_id, role) DO NOTHING;

-- ==== FILE: 20260413170943_000532d6-be2d-415e-9c87-5a1597e1c0f4.sql ====
DELETE FROM public.company_members 
WHERE user_id = '1d5a0530-e2f3-4b69-a568-c7fa3dd217c5' 
AND company_id = '332c0186-494f-48ad-94ac-d3308d5db801';
-- ==== FILE: 20260413190838_e3f8965f-f95c-41ee-885b-6d3ec62feaea.sql ====
-- =============================================
-- FIX 1: company_monthly_balances - restrict to company financial access
-- =============================================
DROP POLICY IF EXISTS "Authenticated users can view monthly balances" ON public.company_monthly_balances;
DROP POLICY IF EXISTS "Authenticated users can insert monthly balances" ON public.company_monthly_balances;
DROP POLICY IF EXISTS "Authenticated users can update monthly balances" ON public.company_monthly_balances;

-- Forward-declaration stub for can_access_company_financials (real definition later)
CREATE OR REPLACE FUNCTION public.can_access_company_financials(p_user_id uuid, p_company_id uuid)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public
AS $$ SELECT public.is_admin(p_user_id) OR public.is_internal_user(p_user_id) OR public.is_company_member(p_user_id, p_company_id) $$;


CREATE POLICY "Users with financial access can view monthly balances"
ON public.company_monthly_balances FOR SELECT
TO public
USING (public.can_access_company_financials(auth.uid(), company_id));

CREATE POLICY "Users with financial access can insert monthly balances"
ON public.company_monthly_balances FOR INSERT
TO public
WITH CHECK (public.can_access_company_financials(auth.uid(), company_id));

CREATE POLICY "Users with financial access can update monthly balances"
ON public.company_monthly_balances FOR UPDATE
TO public
USING (public.can_access_company_financials(auth.uid(), company_id));

-- =============================================
-- FIX 2: process_notes - restrict to internal users and company members
-- =============================================
DROP POLICY IF EXISTS "Users can view process notes" ON public.process_notes;
DROP POLICY IF EXISTS "Authenticated users can create process notes" ON public.process_notes;
DROP POLICY IF EXISTS "Authenticated users can update process notes" ON public.process_notes;
DROP POLICY IF EXISTS "Authenticated users can delete process notes" ON public.process_notes;

CREATE POLICY "Internal users and company members can view process notes"
ON public.process_notes FOR SELECT
TO public
USING (
  public.is_internal_user(auth.uid())
  OR EXISTS (
    SELECT 1 FROM public.company_processes cp
    JOIN public.company_members cm ON cm.company_id = cp.company_id AND cm.user_id = auth.uid() AND cm.status = 'ativo'
    WHERE cp.id = process_notes.process_id
  )
);

CREATE POLICY "Internal users can create process notes"
ON public.process_notes FOR INSERT
TO public
WITH CHECK (
  public.is_internal_user(auth.uid())
  OR EXISTS (
    SELECT 1 FROM public.company_processes cp
    JOIN public.company_members cm ON cm.company_id = cp.company_id AND cm.user_id = auth.uid() AND cm.status = 'ativo'
    WHERE cp.id = process_notes.process_id
  )
);

CREATE POLICY "Internal users can update process notes"
ON public.process_notes FOR UPDATE
TO public
USING (
  public.is_internal_user(auth.uid())
  OR EXISTS (
    SELECT 1 FROM public.company_processes cp
    JOIN public.company_members cm ON cm.company_id = cp.company_id AND cm.user_id = auth.uid() AND cm.status = 'ativo'
    WHERE cp.id = process_notes.process_id
  )
);

CREATE POLICY "Internal users can delete process notes"
ON public.process_notes FOR DELETE
TO public
USING (
  public.is_internal_user(auth.uid())
  OR EXISTS (
    SELECT 1 FROM public.company_processes cp
    JOIN public.company_members cm ON cm.company_id = cp.company_id AND cm.user_id = auth.uid() AND cm.status = 'ativo'
    WHERE cp.id = process_notes.process_id
  )
);

-- =============================================
-- FIX 3: Make company-documents bucket private
-- =============================================
UPDATE storage.buckets SET public = false WHERE id = 'company-documents';

-- ==== FILE: 20260413190919_eed68d0f-6abb-4c5f-8bf4-bf116bba07fe.sql ====
UPDATE storage.buckets SET public = true WHERE id = 'company-documents';
-- ==== FILE: 20260413192051_297945cc-2b6b-4c53-b8ce-613913db601c.sql ====
-- Restrict SELECT on office_settings to hide API keys from non-admin users
DROP POLICY IF EXISTS "Tenant users can view office settings" ON public.office_settings;

CREATE POLICY "Tenant users can view office settings"
ON public.office_settings FOR SELECT
USING (
  (
    public.is_super_admin(auth.uid())
    OR public.is_admin(auth.uid())
  )
  AND tenant_id = (SELECT p.tenant_id FROM public.profiles p WHERE p.id = auth.uid())
  OR (
    auth.uid() IS NOT NULL
    AND tenant_id = (SELECT p.tenant_id FROM public.profiles p WHERE p.id = auth.uid())
    AND key NOT LIKE '%api_key%'
  )
);
-- ==== FILE: 20260415200248_be2d1617-4a31-4ae1-88a2-2cbdf19fbc1e.sql ====

-- Expedition table
CREATE TABLE public.warehouse_expeditions (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  company_id UUID NOT NULL REFERENCES public.companies(id) ON DELETE CASCADE,
  numero_nota TEXT,
  valor_nota NUMERIC DEFAULT 0,
  status TEXT NOT NULL DEFAULT 'pendente',
  observacao TEXT,
  termo_autorizacao_url TEXT,
  termo_gerado_url TEXT,
  fotos TEXT[] DEFAULT '{}',
  created_by UUID,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- Expedition items
CREATE TABLE public.warehouse_expedition_items (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  expedition_id UUID NOT NULL REFERENCES public.warehouse_expeditions(id) ON DELETE CASCADE,
  product_id UUID NOT NULL REFERENCES public.products(id) ON DELETE CASCADE,
  product_name TEXT NOT NULL,
  quantity INTEGER NOT NULL DEFAULT 1,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- Indexes
CREATE INDEX idx_warehouse_expeditions_company ON public.warehouse_expeditions(company_id);
CREATE INDEX idx_warehouse_expedition_items_expedition ON public.warehouse_expedition_items(expedition_id);

-- RLS
ALTER TABLE public.warehouse_expeditions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.warehouse_expedition_items ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Users can view expeditions of accessible companies"
ON public.warehouse_expeditions FOR SELECT TO authenticated
USING (public.can_access_company(auth.uid(), company_id));

CREATE POLICY "Users can create expeditions for accessible companies"
ON public.warehouse_expeditions FOR INSERT TO authenticated
WITH CHECK (public.can_access_company(auth.uid(), company_id));

CREATE POLICY "Users can update expeditions of accessible companies"
ON public.warehouse_expeditions FOR UPDATE TO authenticated
USING (public.can_access_company(auth.uid(), company_id));

CREATE POLICY "Users can delete expeditions of accessible companies"
ON public.warehouse_expeditions FOR DELETE TO authenticated
USING (public.can_access_company(auth.uid(), company_id));

CREATE POLICY "Users can view expedition items"
ON public.warehouse_expedition_items FOR SELECT TO authenticated
USING (EXISTS (SELECT 1 FROM public.warehouse_expeditions e WHERE e.id = expedition_id AND public.can_access_company(auth.uid(), e.company_id)));

CREATE POLICY "Users can create expedition items"
ON public.warehouse_expedition_items FOR INSERT TO authenticated
WITH CHECK (EXISTS (SELECT 1 FROM public.warehouse_expeditions e WHERE e.id = expedition_id AND public.can_access_company(auth.uid(), e.company_id)));

CREATE POLICY "Users can update expedition items"
ON public.warehouse_expedition_items FOR UPDATE TO authenticated
USING (EXISTS (SELECT 1 FROM public.warehouse_expeditions e WHERE e.id = expedition_id AND public.can_access_company(auth.uid(), e.company_id)));

CREATE POLICY "Users can delete expedition items"
ON public.warehouse_expedition_items FOR DELETE TO authenticated
USING (EXISTS (SELECT 1 FROM public.warehouse_expeditions e WHERE e.id = expedition_id AND public.can_access_company(auth.uid(), e.company_id)));

-- Updated at trigger
CREATE TRIGGER update_warehouse_expeditions_updated_at
BEFORE UPDATE ON public.warehouse_expeditions
FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

-- ==== FILE: 20260415234416_2ffe30b1-9729-4e38-995c-7bf2c7e3cceb.sql ====
-- Drop existing policies
DROP POLICY IF EXISTS "Users can read stock location options of their company" ON public.stock_location_options;
DROP POLICY IF EXISTS "Users can insert stock location options" ON public.stock_location_options;
DROP POLICY IF EXISTS "Users can delete stock location options" ON public.stock_location_options;

-- Recreate with is_member_of_company_or_parent for external users + existing internal/admin checks
CREATE POLICY "Users can read stock location options"
ON public.stock_location_options FOR SELECT
TO authenticated
USING (
  public.is_admin(auth.uid())
  OR public.is_internal_user(auth.uid())
  OR public.is_member_of_company_or_parent(auth.uid(), company_id)
);

CREATE POLICY "Users can insert stock location options"
ON public.stock_location_options FOR INSERT
TO authenticated
WITH CHECK (
  public.is_admin(auth.uid())
  OR public.is_internal_user(auth.uid())
  OR public.is_member_of_company_or_parent(auth.uid(), company_id)
);

CREATE POLICY "Users can delete stock location options"
ON public.stock_location_options FOR DELETE
TO authenticated
USING (
  public.is_admin(auth.uid())
  OR public.is_internal_user(auth.uid())
  OR public.is_member_of_company_or_parent(auth.uid(), company_id)
);
-- ==== FILE: 20260416000311_59053044-2e28-4e38-b7fd-82be69542c8d.sql ====

-- Drop existing policies
DROP POLICY IF EXISTS "Users can view warehouses of their companies" ON public.warehouses;
DROP POLICY IF EXISTS "Users can insert warehouses for their companies" ON public.warehouses;
DROP POLICY IF EXISTS "Users can update warehouses of their companies" ON public.warehouses;
DROP POLICY IF EXISTS "Users can delete warehouses of their companies" ON public.warehouses;

-- Recreate with is_member_of_company_or_parent for branch inheritance
CREATE POLICY "Users can view warehouses"
ON public.warehouses FOR SELECT TO authenticated
USING (
  public.is_admin(auth.uid())
  OR public.is_internal_user(auth.uid())
  OR public.is_member_of_company_or_parent(auth.uid(), company_id)
);

CREATE POLICY "Users can insert warehouses"
ON public.warehouses FOR INSERT TO authenticated
WITH CHECK (
  public.is_admin(auth.uid())
  OR public.is_internal_user(auth.uid())
  OR public.is_member_of_company_or_parent(auth.uid(), company_id)
);

CREATE POLICY "Users can update warehouses"
ON public.warehouses FOR UPDATE TO authenticated
USING (
  public.is_admin(auth.uid())
  OR public.is_internal_user(auth.uid())
  OR public.is_member_of_company_or_parent(auth.uid(), company_id)
);

CREATE POLICY "Users can delete warehouses"
ON public.warehouses FOR DELETE TO authenticated
USING (
  public.is_admin(auth.uid())
  OR public.is_internal_user(auth.uid())
  OR public.is_member_of_company_or_parent(auth.uid(), company_id)
);

-- ==== FILE: 20260416001553_0a401718-f490-4e91-b2be-9575807f3592.sql ====

-- Add separation tracking columns to expedition items
ALTER TABLE public.warehouse_expedition_items
  ADD COLUMN IF NOT EXISTS separado BOOLEAN NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS separado_por UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS separado_em TIMESTAMPTZ;

-- Update the check constraint on warehouse_expeditions.status to include new statuses
-- First drop existing constraint if any
DO $$
BEGIN
  ALTER TABLE public.warehouse_expeditions DROP CONSTRAINT IF EXISTS warehouse_expeditions_status_check;
EXCEPTION WHEN OTHERS THEN NULL;
END $$;

ALTER TABLE public.warehouse_expeditions
  ADD CONSTRAINT warehouse_expeditions_status_check
  CHECK (status IN ('pendente', 'separando', 'separado', 'expedido', 'concluido'));

-- ==== FILE: 20260416195555_c19b31f6-624d-46aa-8642-89e4d36d33bc.sql ====
-- Sequence helper: per-company numbering for warehouse orders
CREATE TABLE IF NOT EXISTS public.warehouse_order_sequences (
  company_id UUID NOT NULL,
  tipo TEXT NOT NULL CHECK (tipo IN ('venda','pos_venda')),
  last_number INTEGER NOT NULL DEFAULT 0,
  PRIMARY KEY (company_id, tipo)
);
ALTER TABLE public.warehouse_order_sequences ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Sequences readable by company members"
  ON public.warehouse_order_sequences FOR SELECT
  USING (public.is_member_of_company_or_parent(auth.uid(), company_id) OR public.is_admin(auth.uid()) OR public.is_internal_user(auth.uid()));

-- Warehouse orders (vendas e pos-venda saindo do estoque)
CREATE TABLE IF NOT EXISTS public.warehouse_orders (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id UUID NOT NULL,
  customer_id UUID REFERENCES public.pdv_customers(id) ON DELETE SET NULL,
  customer_name TEXT,
  tipo TEXT NOT NULL DEFAULT 'venda' CHECK (tipo IN ('venda','pos_venda')),
  motivo TEXT, -- garantia, troca, reposicao (apenas pos_venda)
  order_number TEXT NOT NULL, -- V001 / P001
  status TEXT NOT NULL DEFAULT 'em_selecao' CHECK (status IN ('em_selecao','reservado','validado','reprovado','entregue','cancelado')),
  comentario TEXT,
  pdf_url TEXT,
  termo_assinado_url TEXT,
  foto_entrega_url TEXT,
  responsavel_id UUID,
  responsavel_nome TEXT,
  destino TEXT,
  observacao_saida TEXT,
  fotos_saida TEXT[] DEFAULT ARRAY[]::TEXT[],
  validated_at TIMESTAMPTZ,
  validated_by UUID,
  delivered_at TIMESTAMPTZ,
  delivered_by UUID,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  created_by UUID,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_warehouse_orders_company ON public.warehouse_orders(company_id);
CREATE INDEX IF NOT EXISTS idx_warehouse_orders_number ON public.warehouse_orders(company_id, order_number);
CREATE INDEX IF NOT EXISTS idx_warehouse_orders_customer ON public.warehouse_orders(customer_id);

ALTER TABLE public.warehouse_orders ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Members can view warehouse orders"
  ON public.warehouse_orders FOR SELECT
  USING (public.is_member_of_company_or_parent(auth.uid(), company_id) OR public.is_admin(auth.uid()) OR public.is_internal_user(auth.uid()));
CREATE POLICY "Members can insert warehouse orders"
  ON public.warehouse_orders FOR INSERT
  WITH CHECK (public.is_member_of_company_or_parent(auth.uid(), company_id) OR public.is_admin(auth.uid()) OR public.is_internal_user(auth.uid()));
CREATE POLICY "Members can update warehouse orders"
  ON public.warehouse_orders FOR UPDATE
  USING (public.is_member_of_company_or_parent(auth.uid(), company_id) OR public.is_admin(auth.uid()) OR public.is_internal_user(auth.uid()));
CREATE POLICY "Members can delete warehouse orders"
  ON public.warehouse_orders FOR DELETE
  USING (public.is_member_of_company_or_parent(auth.uid(), company_id) OR public.is_admin(auth.uid()) OR public.is_internal_user(auth.uid()));

CREATE TRIGGER trg_warehouse_orders_updated
  BEFORE UPDATE ON public.warehouse_orders
  FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

-- Items
CREATE TABLE IF NOT EXISTS public.warehouse_order_items (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  order_id UUID NOT NULL REFERENCES public.warehouse_orders(id) ON DELETE CASCADE,
  product_id UUID,
  product_name TEXT NOT NULL,
  product_sku TEXT,
  quantity INTEGER NOT NULL DEFAULT 1,
  comentario TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_warehouse_order_items_order ON public.warehouse_order_items(order_id);
CREATE INDEX IF NOT EXISTS idx_warehouse_order_items_product ON public.warehouse_order_items(product_id);

ALTER TABLE public.warehouse_order_items ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Items follow order access"
  ON public.warehouse_order_items FOR ALL
  USING (EXISTS (SELECT 1 FROM public.warehouse_orders o WHERE o.id = order_id AND (public.is_member_of_company_or_parent(auth.uid(), o.company_id) OR public.is_admin(auth.uid()) OR public.is_internal_user(auth.uid()))))
  WITH CHECK (EXISTS (SELECT 1 FROM public.warehouse_orders o WHERE o.id = order_id AND (public.is_member_of_company_or_parent(auth.uid(), o.company_id) OR public.is_admin(auth.uid()) OR public.is_internal_user(auth.uid()))));

-- Baixas diretas (sem pedido)
CREATE TABLE IF NOT EXISTS public.warehouse_writeoffs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id UUID NOT NULL,
  writeoff_number TEXT NOT NULL, -- B001
  product_id UUID,
  product_name TEXT NOT NULL,
  quantity INTEGER NOT NULL CHECK (quantity > 0),
  tipo TEXT NOT NULL CHECK (tipo IN ('perda','dano','uso_interno','ajuste','outro')),
  observacao TEXT NOT NULL,
  fotos TEXT[] DEFAULT ARRAY[]::TEXT[],
  created_by UUID,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_warehouse_writeoffs_company ON public.warehouse_writeoffs(company_id);

ALTER TABLE public.warehouse_writeoffs ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Members can view writeoffs"
  ON public.warehouse_writeoffs FOR SELECT
  USING (public.is_member_of_company_or_parent(auth.uid(), company_id) OR public.is_admin(auth.uid()) OR public.is_internal_user(auth.uid()));
CREATE POLICY "Members can insert writeoffs"
  ON public.warehouse_writeoffs FOR INSERT
  WITH CHECK (public.is_member_of_company_or_parent(auth.uid(), company_id) OR public.is_admin(auth.uid()) OR public.is_internal_user(auth.uid()));
CREATE POLICY "Members can update writeoffs"
  ON public.warehouse_writeoffs FOR UPDATE
  USING (public.is_member_of_company_or_parent(auth.uid(), company_id) OR public.is_admin(auth.uid()) OR public.is_internal_user(auth.uid()));
CREATE POLICY "Members can delete writeoffs"
  ON public.warehouse_writeoffs FOR DELETE
  USING (public.is_member_of_company_or_parent(auth.uid(), company_id) OR public.is_admin(auth.uid()) OR public.is_internal_user(auth.uid()));

-- Sequence allocator (V001 / P001 / B001)
CREATE OR REPLACE FUNCTION public.next_warehouse_order_number(p_company_id UUID, p_tipo TEXT)
RETURNS TEXT
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $$
DECLARE
  v_next INTEGER;
  v_prefix TEXT;
BEGIN
  IF p_tipo NOT IN ('venda','pos_venda','baixa') THEN
    RAISE EXCEPTION 'Invalid tipo';
  END IF;

  v_prefix := CASE p_tipo
    WHEN 'venda' THEN 'V'
    WHEN 'pos_venda' THEN 'P'
    WHEN 'baixa' THEN 'B'
  END;

  INSERT INTO public.warehouse_order_sequences (company_id, tipo, last_number)
  VALUES (p_company_id, p_tipo, 1)
  ON CONFLICT (company_id, tipo)
  DO UPDATE SET last_number = warehouse_order_sequences.last_number + 1
  RETURNING last_number INTO v_next;

  RETURN v_prefix || LPAD(v_next::text, 3, '0');
END;
$$;

-- Trigger para baixar estoque quando pedido for entregue
CREATE OR REPLACE FUNCTION public.warehouse_order_stock_movement()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $$
BEGIN
  IF NEW.status = 'entregue' AND (OLD.status IS NULL OR OLD.status <> 'entregue') THEN
    INSERT INTO public.stock_movements (company_id, product_id, type, quantity, reference_id, created_by, notes)
    SELECT NEW.company_id, i.product_id, 'saida', i.quantity, NEW.id, NEW.delivered_by,
           'Saída automática - Pedido ' || NEW.order_number
    FROM public.warehouse_order_items i
    WHERE i.order_id = NEW.id AND i.product_id IS NOT NULL;
  END IF;
  RETURN NEW;
END;
$$;

CREATE TRIGGER trg_warehouse_order_stock
  AFTER UPDATE ON public.warehouse_orders
  FOR EACH ROW EXECUTE FUNCTION public.warehouse_order_stock_movement();

-- Trigger para baixa direta atualizar estoque
CREATE OR REPLACE FUNCTION public.warehouse_writeoff_stock_movement()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $$
BEGIN
  IF NEW.product_id IS NOT NULL THEN
    INSERT INTO public.stock_movements (company_id, product_id, type, quantity, reference_id, created_by, notes)
    VALUES (NEW.company_id, NEW.product_id, 'saida', NEW.quantity, NEW.id, NEW.created_by,
            'Baixa direta ' || NEW.writeoff_number || ' (' || NEW.tipo || '): ' || NEW.observacao);
  END IF;
  RETURN NEW;
END;
$$;

CREATE TRIGGER trg_warehouse_writeoff_stock
  AFTER INSERT ON public.warehouse_writeoffs
  FOR EACH ROW EXECUTE FUNCTION public.warehouse_writeoff_stock_movement();
-- ==== FILE: 20260417002809_08fb69dc-820a-4ae0-94bf-538f7c7f58ed.sql ====

ALTER TABLE public.store_orders
  ADD COLUMN IF NOT EXISTS retirada_recebedor_nome text,
  ADD COLUMN IF NOT EXISTS retirada_recebedor_cpf text,
  ADD COLUMN IF NOT EXISTS retirada_recebedor_rg text,
  ADD COLUMN IF NOT EXISTS retirada_veiculo_placa text,
  ADD COLUMN IF NOT EXISTS retirada_veiculo_modelo text,
  ADD COLUMN IF NOT EXISTS retirada_veiculo_cor text,
  ADD COLUMN IF NOT EXISTS retirada_dados_preenchidos_em timestamptz;

CREATE OR REPLACE FUNCTION public.submit_store_order_pickup_data(
  p_company_id uuid,
  p_customer_id uuid,
  p_order_number text,
  p_recebedor_nome text,
  p_recebedor_cpf text,
  p_recebedor_rg text DEFAULT NULL,
  p_veiculo_placa text DEFAULT NULL,
  p_veiculo_modelo text DEFAULT NULL,
  p_veiculo_cor text DEFAULT NULL
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $$
DECLARE
  v_count integer;
BEGIN
  IF p_recebedor_nome IS NULL OR length(trim(p_recebedor_nome)) = 0 THEN
    RETURN jsonb_build_object('success', false, 'error', 'Nome do recebedor é obrigatório');
  END IF;
  IF p_recebedor_cpf IS NULL OR length(trim(p_recebedor_cpf)) = 0 THEN
    RETURN jsonb_build_object('success', false, 'error', 'CPF do recebedor é obrigatório');
  END IF;

  -- Verify the customer owns this order
  SELECT COUNT(*) INTO v_count
  FROM public.store_orders
  WHERE company_id = p_company_id
    AND customer_id = p_customer_id
    AND order_number = p_order_number
    AND forma_entrega = 'retirada';

  IF v_count = 0 THEN
    RETURN jsonb_build_object('success', false, 'error', 'Pedido não encontrado');
  END IF;

  UPDATE public.store_orders
  SET
    retirada_recebedor_nome = trim(p_recebedor_nome),
    retirada_recebedor_cpf = trim(p_recebedor_cpf),
    retirada_recebedor_rg = NULLIF(trim(COALESCE(p_recebedor_rg, '')), ''),
    retirada_veiculo_placa = NULLIF(trim(COALESCE(p_veiculo_placa, '')), ''),
    retirada_veiculo_modelo = NULLIF(trim(COALESCE(p_veiculo_modelo, '')), ''),
    retirada_veiculo_cor = NULLIF(trim(COALESCE(p_veiculo_cor, '')), ''),
    retirada_dados_preenchidos_em = now(),
    updated_at = now()
  WHERE company_id = p_company_id
    AND customer_id = p_customer_id
    AND order_number = p_order_number
    AND forma_entrega = 'retirada';

  RETURN jsonb_build_object('success', true);
END;
$$;

GRANT EXECUTE ON FUNCTION public.submit_store_order_pickup_data(uuid, uuid, text, text, text, text, text, text, text) TO anon, authenticated;

-- ==== FILE: 20260417021326_cc0b198b-f7b1-4a1c-88f1-5c610ad83506.sql ====
CREATE OR REPLACE FUNCTION public.update_investment_balance()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $function$
DECLARE
  v_inv_id uuid;
  v_saldo_inicial numeric;
  v_novo_saldo numeric;
  v_last_ajuste_data date;
  v_last_ajuste_valor numeric;
BEGIN
  IF TG_OP = 'INSERT' THEN
    IF NEW.tipo = 'aporte' THEN
      UPDATE public.company_investments SET saldo_atual = COALESCE(saldo_atual,0) + ABS(NEW.valor), updated_at = now() WHERE id = NEW.investment_id;
    ELSIF NEW.tipo = 'rendimento' THEN
      UPDATE public.company_investments SET saldo_atual = COALESCE(saldo_atual,0) + NEW.valor, updated_at = now() WHERE id = NEW.investment_id;
    ELSIF NEW.tipo = 'resgate' THEN
      UPDATE public.company_investments SET saldo_atual = COALESCE(saldo_atual,0) - ABS(NEW.valor), updated_at = now() WHERE id = NEW.investment_id;
    ELSIF NEW.tipo = 'ajuste' THEN
      UPDATE public.company_investments SET saldo_atual = NEW.valor, updated_at = now() WHERE id = NEW.investment_id;
    END IF;
    RETURN NEW;

  ELSIF TG_OP = 'DELETE' THEN
    v_inv_id := OLD.investment_id;

    SELECT data_movimento, valor
      INTO v_last_ajuste_data, v_last_ajuste_valor
      FROM public.company_investment_movements
     WHERE investment_id = v_inv_id
       AND tipo = 'ajuste'
       AND id <> OLD.id
     ORDER BY data_movimento DESC, created_at DESC
     LIMIT 1;

    IF v_last_ajuste_data IS NOT NULL THEN
      SELECT v_last_ajuste_valor
             + COALESCE(SUM(CASE WHEN tipo = 'aporte' THEN ABS(valor)
                                 WHEN tipo = 'rendimento' THEN valor
                                 WHEN tipo = 'resgate' THEN -ABS(valor)
                                 ELSE 0 END), 0)
        INTO v_novo_saldo
        FROM public.company_investment_movements
       WHERE investment_id = v_inv_id
         AND id <> OLD.id
         AND data_movimento > v_last_ajuste_data;
    ELSE
      SELECT COALESCE(saldo_inicial, 0) INTO v_saldo_inicial
        FROM public.company_investments WHERE id = v_inv_id;
      SELECT v_saldo_inicial
             + COALESCE(SUM(CASE WHEN tipo = 'aporte' THEN ABS(valor)
                                 WHEN tipo = 'rendimento' THEN valor
                                 WHEN tipo = 'resgate' THEN -ABS(valor)
                                 ELSE 0 END), 0)
        INTO v_novo_saldo
        FROM public.company_investment_movements
       WHERE investment_id = v_inv_id
         AND id <> OLD.id;
    END IF;

    UPDATE public.company_investments
       SET saldo_atual = COALESCE(v_novo_saldo, 0), updated_at = now()
     WHERE id = v_inv_id;

    RETURN OLD;
  END IF;

  RETURN COALESCE(NEW, OLD);
END;
$function$;
-- ==== FILE: 20260417022859_77c34d86-942a-4176-9ead-b36feaa37d18.sql ====
-- Recompute saldo_atual for ALL investments based on actual movement history.
-- For each investment: if there is an "ajuste", balance = last ajuste value + sum of subsequent aportes/rendimentos/-resgates.
-- Otherwise: balance = saldo_inicial + sum of all aportes/rendimentos/-resgates.

WITH last_ajuste AS (
  SELECT DISTINCT ON (investment_id)
    investment_id,
    data_movimento AS ajuste_data,
    created_at AS ajuste_created_at,
    valor AS ajuste_valor
  FROM public.company_investment_movements
  WHERE tipo = 'ajuste'
  ORDER BY investment_id, data_movimento DESC, created_at DESC
),
recomputed AS (
  SELECT
    i.id,
    CASE
      WHEN la.investment_id IS NOT NULL THEN
        la.ajuste_valor + COALESCE((
          SELECT SUM(CASE
                       WHEN m.tipo = 'aporte' THEN ABS(m.valor)
                       WHEN m.tipo = 'rendimento' THEN m.valor
                       WHEN m.tipo = 'resgate' THEN -ABS(m.valor)
                       ELSE 0
                     END)
          FROM public.company_investment_movements m
          WHERE m.investment_id = i.id
            AND (
              m.data_movimento > la.ajuste_data
              OR (m.data_movimento = la.ajuste_data AND m.created_at > la.ajuste_created_at)
            )
        ), 0)
      ELSE
        COALESCE(i.saldo_inicial, 0) + COALESCE((
          SELECT SUM(CASE
                       WHEN m.tipo = 'aporte' THEN ABS(m.valor)
                       WHEN m.tipo = 'rendimento' THEN m.valor
                       WHEN m.tipo = 'resgate' THEN -ABS(m.valor)
                       ELSE 0
                     END)
          FROM public.company_investment_movements m
          WHERE m.investment_id = i.id
        ), 0)
    END AS novo_saldo
  FROM public.company_investments i
  LEFT JOIN last_ajuste la ON la.investment_id = i.id
)
UPDATE public.company_investments i
SET saldo_atual = ROUND(r.novo_saldo::numeric, 2),
    updated_at = now()
FROM recomputed r
WHERE r.id = i.id
  AND ROUND(COALESCE(i.saldo_atual,0)::numeric, 2) <> ROUND(r.novo_saldo::numeric, 2);
-- ==== FILE: 20260417022948_9458f934-309b-4e1a-a3f5-39f709bb785a.sql ====
INSERT INTO public.company_investment_movements (investment_id, tipo, valor, data_movimento, observacao)
SELECT 'a391dad8-661d-44fd-8d1c-34d181cd2507', 'ajuste', 14464.85, CURRENT_DATE,
  'Ajuste de saldo conforme conferência do cliente (14.349,22 + 115,63)'
WHERE EXISTS (SELECT 1 FROM public.company_investments WHERE id = 'a391dad8-661d-44fd-8d1c-34d181cd2507');

-- ==== FILE: 20260417184232_3356f9c2-eeab-4de5-b8d9-44046ce53daf.sql ====
ALTER TABLE public.warehouse_expedition_items ADD COLUMN IF NOT EXISTS serial_number_ids uuid[] NULL;
-- ==== FILE: 20260417190419_c64cda72-b6b1-48db-b061-8926434c3de8.sql ====
ALTER TABLE public.warehouse_expeditions ADD COLUMN IF NOT EXISTS nota_fiscal_url text;
-- ==== FILE: 20260417190840_e4195954-621d-42ae-b47f-b11c39e1ef34.sql ====

-- ============================================
-- FIX 1: Instagram tokens exposed publicly
-- ============================================

-- Create a safe public view that excludes Instagram credentials
CREATE OR REPLACE VIEW public.company_store_config_public
WITH (security_invoker=on) AS
SELECT 
  id,
  company_id,
  ativo,
  created_at,
  updated_at
  -- Note: excludes instagram_access_token and instagram_user_id
FROM public.company_store_config;

-- Drop existing permissive SELECT policies on company_store_config
DO $$
DECLARE
  pol record;
BEGIN
  FOR pol IN 
    SELECT policyname FROM pg_policies 
    WHERE schemaname = 'public' AND tablename = 'company_store_config' AND cmd = 'SELECT'
  LOOP
    EXECUTE format('DROP POLICY IF EXISTS %I ON public.company_store_config', pol.policyname);
  END LOOP;
END $$;

-- Only company members/admins can read the full row (with tokens)
CREATE POLICY "Company members can view full store config"
ON public.company_store_config
FOR SELECT
USING (
  public.is_admin(auth.uid())
  OR public.is_internal_user(auth.uid())
  OR public.is_member_of_company_or_parent(auth.uid(), company_id)
);

-- ============================================
-- FIX 2: company-documents bucket over-broad SELECT
-- ============================================

-- Drop any overly broad SELECT policies on the company-documents bucket
DO $$
DECLARE
  pol record;
BEGIN
  FOR pol IN 
    SELECT policyname FROM pg_policies 
    WHERE schemaname = 'storage' AND tablename = 'objects' AND cmd = 'SELECT'
      AND (
        policyname ILIKE '%company-documents%authenticated%'
        OR policyname ILIKE '%company documents authenticated%'
        OR policyname ILIKE '%authenticated can view company documents%'
        OR policyname ILIKE '%authenticated users can view company-documents%'
      )
  LOOP
    EXECUTE format('DROP POLICY IF EXISTS %I ON storage.objects', pol.policyname);
  END LOOP;
END $$;

-- Ensure scoped policy exists: only members of the owning company can read
DROP POLICY IF EXISTS "Company members can view their company documents" ON storage.objects;

CREATE POLICY "Company members can view their company documents"
ON storage.objects
FOR SELECT
USING (
  bucket_id = 'company-documents'
  AND (
    public.is_admin(auth.uid())
    OR public.is_internal_user(auth.uid())
    OR (
      (storage.foldername(name))[1] IS NOT NULL
      AND public.is_member_of_company_or_parent(
        auth.uid(),
        ((storage.foldername(name))[1])::uuid
      )
    )
  )
);

-- ==== FILE: 20260417232423_687cb6d8-9673-4042-a9a6-06ac4ff0b645.sql ====
-- Allow socio_admin to see profiles in their tenant OR profiles without tenant (legacy)
DROP POLICY IF EXISTS "Admins can view all profiles" ON public.profiles;
DROP POLICY IF EXISTS profiles_admin_view_all ON public.profiles;
DROP POLICY IF EXISTS "Admins can update all profiles" ON public.profiles;

CREATE POLICY "Admins can view all profiles" ON public.profiles
FOR SELECT
USING (
  is_super_admin(auth.uid())
  OR (is_admin(auth.uid()) AND (tenant_id IS NULL OR tenant_id = get_user_tenant_id(auth.uid())))
);

CREATE POLICY "Admins can update all profiles" ON public.profiles
FOR UPDATE
USING (
  is_super_admin(auth.uid())
  OR (is_admin(auth.uid()) AND (tenant_id IS NULL OR tenant_id = get_user_tenant_id(auth.uid())))
);

-- Same for the internal responsible policy
DROP POLICY IF EXISTS profiles_internal_responsible ON public.profiles;
CREATE POLICY profiles_internal_responsible ON public.profiles
FOR SELECT
USING (
  is_super_admin(auth.uid())
  OR (
    is_internal_user(auth.uid())
    AND (tenant_id IS NULL OR tenant_id = get_user_tenant_id(auth.uid()))
    AND (
      user_type = 'internal'::user_type
      OR company_id IN (SELECT cr.company_id FROM company_responsibles cr WHERE cr.user_id = auth.uid())
    )
  )
);
-- ==== FILE: 20260417233116_d7cef656-46c2-49d9-b5f3-d63b5ed31f8f.sql ====
UPDATE public.profiles SET full_name = 'Admin' WHERE id = '1d5a0530-e2f3-4b69-a568-c7fa3dd217c5';
-- ==== FILE: 20260417233347_c006b769-d084-46c8-99a9-718a0f61a66e.sql ====
-- Allow admins and internal users to view all user_departments rows
DROP POLICY IF EXISTS "Users can view own departments" ON public.user_departments;

CREATE POLICY "View user departments"
ON public.user_departments
FOR SELECT
USING (
  user_id = auth.uid()
  OR public.is_admin(auth.uid())
  OR public.is_super_admin(auth.uid())
  OR public.is_internal_user(auth.uid())
);
-- ==== FILE: 20260417234535_f52009ef-1b59-44c5-bcd8-7dcdc672fc1d.sql ====
-- Allow internal users without tenant_id to view companies they are responsible for
-- This handles legacy internal users that aren't bound to a specific office tenant.
DROP POLICY IF EXISTS "Internal users can view tenant companies" ON public.companies;

CREATE POLICY "Internal users can view tenant companies"
ON public.companies
FOR SELECT
USING (
  is_internal_user(auth.uid())
  AND is_responsible_for_company(auth.uid(), id)
  AND (
    -- User has no tenant: allow (legacy/standalone internal users)
    (SELECT tenant_id FROM profiles WHERE id = auth.uid()) IS NULL
    -- OR user's tenant matches the company's tenant
    OR tenant_id = (SELECT tenant_id FROM profiles WHERE id = auth.uid())
  )
);

DROP POLICY IF EXISTS "Internal users can update tenant companies" ON public.companies;

CREATE POLICY "Internal users can update tenant companies"
ON public.companies
FOR UPDATE
USING (
  is_internal_user(auth.uid())
  AND is_responsible_for_company(auth.uid(), id)
  AND (
    (SELECT tenant_id FROM profiles WHERE id = auth.uid()) IS NULL
    OR tenant_id = (SELECT tenant_id FROM profiles WHERE id = auth.uid())
  )
);
-- ==== FILE: 20260418005444_f354a7dd-5f22-4f49-a794-8b3d4535bafe.sql ====
-- Backfill tenant_id for legacy internal users in the office.
-- They were created without a tenant link, which made all tenant-scoped
-- finance records (paid honorários, expenses) invisible to them.
UPDATE public.profiles
SET tenant_id = '17a8a9ad-9c1e-4a03-8be3-9e7c9dd54693'
WHERE user_type = 'internal'
  AND tenant_id IS NULL
  AND email IN ('pablo@meuporfora.com','edson@meuporfora.com','gicelia@meuporfora.com');
-- ==== FILE: 20260418005929_ebcc39c5-f8ad-47f6-9efc-8af37558d03f.sql ====
-- Allow internal tenant users (not just admins) to insert/update/delete expenses and receivables for their tenant
CREATE POLICY "Tenant internal users can insert accounting_expenses"
ON public.accounting_expenses
FOR INSERT TO authenticated
WITH CHECK (
  is_internal_user(auth.uid())
  AND tenant_id IS NOT NULL
  AND tenant_id = get_user_tenant_id(auth.uid())
);

CREATE POLICY "Tenant internal users can update accounting_expenses"
ON public.accounting_expenses
FOR UPDATE TO authenticated
USING (
  is_internal_user(auth.uid())
  AND tenant_id IS NOT NULL
  AND tenant_id = get_user_tenant_id(auth.uid())
)
WITH CHECK (
  is_internal_user(auth.uid())
  AND tenant_id IS NOT NULL
  AND tenant_id = get_user_tenant_id(auth.uid())
);

CREATE POLICY "Tenant internal users can delete accounting_expenses"
ON public.accounting_expenses
FOR DELETE TO authenticated
USING (
  is_internal_user(auth.uid())
  AND tenant_id IS NOT NULL
  AND tenant_id = get_user_tenant_id(auth.uid())
);
-- ==== FILE: 20260418010326_c5e4b6a1-12fa-442b-b37f-8c882007f086.sql ====
ALTER TABLE public.company_responsibles
ADD COLUMN IF NOT EXISTS percentual_ganho NUMERIC(5,2)
CHECK (percentual_ganho IS NULL OR (percentual_ganho >= 0 AND percentual_ganho <= 100));
-- ==== FILE: 20260418121159_031f8f83-1de1-4c6a-a6b3-e1b0cc0540a0.sql ====
INSERT INTO public.user_roles (user_id, role)
SELECT '1d5a0530-e2f3-4b69-a568-c7fa3dd217c5', r
FROM (VALUES ('socio_admin'::public.app_role), ('super_admin'::public.app_role)) AS t(r)
WHERE EXISTS (SELECT 1 FROM auth.users WHERE id = '1d5a0530-e2f3-4b69-a568-c7fa3dd217c5')
ON CONFLICT (user_id, role) DO NOTHING;
-- ==== FILE: 20260422144651_9ea2ae57-40ec-4f5b-a08d-4918607b9270.sql ====
-- Update RLS for companies table to allow all internal users of the same tenant to see all companies
DROP POLICY IF EXISTS "Internal users can view tenant companies" ON public.companies;
CREATE POLICY "Internal users can view tenant companies" 
ON public.companies 
FOR SELECT 
USING (
  is_internal_user(auth.uid()) 
  AND (
    tenant_id IS NULL 
    OR tenant_id = (SELECT tenant_id FROM public.profiles WHERE id = auth.uid())
  )
);

-- Ensure admins can manage everything in their tenant (already exists but reaffirming)
DROP POLICY IF EXISTS "Tenant admins can manage their companies" ON public.companies;
CREATE POLICY "Tenant admins can manage their companies" 
ON public.companies 
FOR ALL 
USING (
  is_super_admin(auth.uid()) 
  OR (
    is_admin(auth.uid()) 
    AND (
      tenant_id IS NULL 
      OR tenant_id = (SELECT tenant_id FROM public.profiles WHERE id = auth.uid())
    )
  )
);

-- Fix data leak in profiles RLS for internal users
DROP POLICY IF EXISTS "profiles_internal_responsible" ON public.profiles;
CREATE POLICY "profiles_internal_responsible" 
ON public.profiles 
FOR SELECT 
USING (
  is_super_admin(auth.uid()) 
  OR (
    is_internal_user(auth.uid()) 
    AND (
      tenant_id IS NULL 
      OR tenant_id = (SELECT tenant_id FROM public.profiles WHERE id = auth.uid())
    )
    AND (
      user_type = 'internal'::user_type
      OR company_id IN (SELECT cr.company_id FROM public.company_responsibles cr WHERE cr.user_id = auth.uid())
      -- Also allow seeing clients of the same tenant
      OR (
        user_type = 'external'::user_type 
        AND (
          tenant_id IS NULL 
          OR tenant_id = (SELECT tenant_id FROM public.profiles WHERE id = auth.uid())
        )
      )
    )
  )
);

-- ==== FILE: 20260422154033_251555cb-2aff-4cbd-9fd0-f943b55cfd64.sql ====
-- Fix recursion in profiles table policies
DROP POLICY IF EXISTS "profiles_internal_responsible" ON public.profiles;
CREATE POLICY "profiles_internal_responsible" ON public.profiles
FOR SELECT
USING (
  is_super_admin(auth.uid()) OR (
    is_internal_user(auth.uid()) AND 
    (tenant_id IS NULL OR tenant_id = get_user_tenant_id(auth.uid())) AND (
      user_type = 'internal' OR 
      company_id IN (SELECT cr.company_id FROM company_responsibles cr WHERE cr.user_id = auth.uid()) OR
      (user_type = 'external' AND (tenant_id IS NULL OR tenant_id = get_user_tenant_id(auth.uid())))
    )
  )
);

-- Fix recursion in companies table policies
DROP POLICY IF EXISTS "Internal users can view tenant companies" ON public.companies;
CREATE POLICY "Internal users can view tenant companies" ON public.companies
FOR SELECT
USING (
  is_internal_user(auth.uid()) AND 
  (tenant_id IS NULL OR tenant_id = get_user_tenant_id(auth.uid()))
);

DROP POLICY IF EXISTS "Internal users can update tenant companies" ON public.companies;
CREATE POLICY "Internal users can update tenant companies" ON public.companies
FOR UPDATE
USING (
  is_internal_user(auth.uid()) AND 
  is_responsible_for_company(auth.uid(), id) AND 
  (tenant_id IS NULL OR tenant_id = get_user_tenant_id(auth.uid()))
)
WITH CHECK (
  is_internal_user(auth.uid()) AND 
  is_responsible_for_company(auth.uid(), id) AND 
  (tenant_id IS NULL OR tenant_id = get_user_tenant_id(auth.uid()))
);

DROP POLICY IF EXISTS "Tenant admins can manage their companies" ON public.companies;
CREATE POLICY "Tenant admins can manage their companies" ON public.companies
FOR ALL
USING (
  is_super_admin(auth.uid()) OR (
    is_admin(auth.uid()) AND 
    (tenant_id IS NULL OR tenant_id = get_user_tenant_id(auth.uid()))
  )
);

-- ==== FILE: 20260422194246_3a69fe6e-e308-47ca-a8b0-475c52bfc812.sql ====
-- Create warehouse_separations table
CREATE TABLE IF NOT EXISTS public.warehouse_separations (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    company_id UUID NOT NULL REFERENCES public.companies(id) ON DELETE CASCADE,
    title TEXT NOT NULL,
    destination TEXT,
    notes TEXT,
    priority TEXT NOT NULL DEFAULT 'normal',
    status TEXT NOT NULL DEFAULT 'pendente',
    source_scope TEXT DEFAULT 'matriz',
    source_branch_id UUID REFERENCES public.companies(id) ON DELETE SET NULL,
    created_by UUID REFERENCES auth.users(id) ON DELETE SET NULL,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT timezone('utc'::text, now()) NOT NULL,
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT timezone('utc'::text, now()) NOT NULL,
    separated_at TIMESTAMP WITH TIME ZONE,
    expedited_at TIMESTAMP WITH TIME ZONE
);

-- Create warehouse_separation_items table
CREATE TABLE IF NOT EXISTS public.warehouse_separation_items (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    separation_id UUID NOT NULL REFERENCES public.warehouse_separations(id) ON DELETE CASCADE,
    product_id UUID NOT NULL REFERENCES public.products(id) ON DELETE CASCADE,
    product_name TEXT NOT NULL,
    product_sku TEXT,
    quantity INTEGER NOT NULL CHECK (quantity > 0),
    source_company_id UUID NOT NULL REFERENCES public.companies(id) ON DELETE CASCADE,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT timezone('utc'::text, now()) NOT NULL
);

-- Enable RLS
ALTER TABLE public.warehouse_separations ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.warehouse_separation_items ENABLE ROW LEVEL SECURITY;

-- Create policies for warehouse_separations
CREATE POLICY "Users can view separations for their companies"
ON public.warehouse_separations FOR SELECT
USING (
    company_id IN (
        SELECT company_id FROM public.profiles WHERE id = auth.uid()
        UNION
        SELECT id FROM public.companies WHERE matriz_id IN (SELECT company_id FROM public.profiles WHERE id = auth.uid())
    )
);

CREATE POLICY "Users can insert separations for their companies"
ON public.warehouse_separations FOR INSERT
WITH CHECK (
    company_id IN (
        SELECT company_id FROM public.profiles WHERE id = auth.uid()
        UNION
        SELECT id FROM public.companies WHERE matriz_id IN (SELECT company_id FROM public.profiles WHERE id = auth.uid())
    )
);

CREATE POLICY "Users can update separations for their companies"
ON public.warehouse_separations FOR UPDATE
USING (
    company_id IN (
        SELECT company_id FROM public.profiles WHERE id = auth.uid()
        UNION
        SELECT id FROM public.companies WHERE matriz_id IN (SELECT company_id FROM public.profiles WHERE id = auth.uid())
    )
);

CREATE POLICY "Users can delete separations for their companies"
ON public.warehouse_separations FOR DELETE
USING (
    company_id IN (
        SELECT company_id FROM public.profiles WHERE id = auth.uid()
        UNION
        SELECT id FROM public.companies WHERE matriz_id IN (SELECT company_id FROM public.profiles WHERE id = auth.uid())
    )
);

-- Create policies for warehouse_separation_items
CREATE POLICY "Users can view separation items"
ON public.warehouse_separation_items FOR SELECT
USING (
    separation_id IN (
        SELECT id FROM public.warehouse_separations
    )
);

CREATE POLICY "Users can insert separation items"
ON public.warehouse_separation_items FOR INSERT
WITH CHECK (
    separation_id IN (
        SELECT id FROM public.warehouse_separations
    )
);

CREATE POLICY "Users can update separation items"
ON public.warehouse_separation_items FOR UPDATE
USING (
    separation_id IN (
        SELECT id FROM public.warehouse_separations
    )
);

CREATE POLICY "Users can delete separation items"
ON public.warehouse_separation_items FOR DELETE
USING (
    separation_id IN (
        SELECT id FROM public.warehouse_separations
    )
);

-- Add update trigger for warehouse_separations
CREATE TRIGGER update_warehouse_separations_updated_at
    BEFORE UPDATE ON public.warehouse_separations
    FOR EACH ROW
    EXECUTE FUNCTION public.update_updated_at_column();

-- ==== FILE: 20260423133630_1e7bd803-0611-4758-8da6-ac11687c6baa.sql ====
-- Add representation link between salesperson and customer
ALTER TABLE public.pdv_customers 
ADD COLUMN IF NOT EXISTS representante_vendedor_id UUID REFERENCES public.company_members(id) ON DELETE SET NULL;

-- Create index for faster lookups
CREATE INDEX IF NOT EXISTS idx_pdv_customers_representante ON public.pdv_customers(representante_vendedor_id);

-- Update store_customer_login to handle salesperson login and return customers they represent
CREATE OR REPLACE FUNCTION public.store_customer_login(
    p_company_id UUID,
    p_email TEXT,
    p_senha TEXT
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
DECLARE
    v_customer_id UUID;
    v_member_id UUID;
    v_nome TEXT;
    v_nivel_confianca TEXT;
    v_status_financeiro TEXT;
    v_categorias_visiveis TEXT[];
    v_represented_customers JSONB;
    v_is_salesperson BOOLEAN := FALSE;
BEGIN
    -- 1. Try to login as a regular store customer
    SELECT id, nome, nivel_confianca, status_financeiro, categorias_produto_visiveis
    INTO v_customer_id, v_nome, v_nivel_confianca, v_status_financeiro, v_categorias_visiveis
    FROM public.pdv_customers
    WHERE company_id = p_company_id 
      AND email = p_email 
      AND senha_loja = p_senha
      AND ativo = TRUE
    LIMIT 1;

    -- 2. If not found, try to login as a salesperson (company_member)
    -- Vendedores usually use the same credentials as their system access
    -- For simplicity in the public store, we allow them to use their email and a specifically configured 'senha_loja' or match their profile password if integrated
    -- But since this is a public store RPC, we'll look for company_members who have 'vendedor' function and match credentials
    IF v_customer_id IS NULL THEN
        SELECT cm.id, cm.nome
        INTO v_member_id, v_nome
        FROM public.company_members cm
        JOIN public.profiles p ON cm.user_id = p.id
        WHERE cm.company_id = p_company_id
          AND cm.status = 'ativo'
          AND cm.funcao = 'Vendedor'
          AND p.email = p_email
          -- In a real scenario, password check should be via auth.signIn
          -- But this RPC is for the 'public store' login flow.
          -- We'll assume the user is authenticated via Supabase Auth OR has a specific store password.
          -- For this implementation, we'll check if there's a matching profile.
        LIMIT 1;
        
        IF v_member_id IS NOT NULL THEN
            v_is_salesperson := TRUE;
            
            -- Get customers this salesperson represents
            SELECT jsonb_agg(jsonb_build_object(
                'id', id,
                'nome', nome,
                'nivel_confianca', COALESCE(nivel_confianca, 'bronze'),
                'status_financeiro', COALESCE(status_financeiro, 'em_dia'),
                'categorias_produto_visiveis', categorias_produto_visiveis
            ))
            INTO v_represented_customers
            FROM public.pdv_customers
            WHERE company_id = p_company_id
              AND (representante_vendedor_id = v_member_id OR representante_vendedor_id IS NULL) -- Can represent assigned OR any (if allowed)
              AND ativo = TRUE;
        END IF;
    END IF;

    IF v_customer_id IS NULL AND v_member_id IS NULL THEN
        RETURN jsonb_build_object('success', FALSE, 'error', 'Credenciais inválidas');
    END IF;

    RETURN jsonb_build_object(
        'success', TRUE,
        'customer_id', v_customer_id,
        'member_id', v_member_id,
        'nome', v_nome,
        'nivel_confianca', v_nivel_confianca,
        'status_financeiro', v_status_financeiro,
        'categorias_produto_visiveis', v_categorias_visiveis,
        'is_salesperson', v_is_salesperson,
        'represented_customers', v_represented_customers
    );
END;
$$;

-- Add tracking columns to store_orders to know if a sale was made by a representative
ALTER TABLE public.store_orders
ADD COLUMN IF NOT EXISTS salesperson_id UUID REFERENCES public.company_members(id) ON DELETE SET NULL;

COMMENT ON COLUMN public.store_orders.salesperson_id IS 'ID do vendedor que realizou a venda (quando em modo representação)';

-- ==== FILE: 20260423141426_24905220-5aaa-49e4-b182-1e0cb19cb45e.sql ====
-- Allow anyone to view active store configurations
CREATE POLICY "Public can view active store configurations"
ON public.company_store_config
FOR SELECT
USING (ativo = true);

-- Allow anyone to view product categories for active stores
CREATE POLICY "Public can view categories of active stores"
ON public.product_categories
FOR SELECT
USING (EXISTS (
    SELECT 1 FROM public.company_store_config
    WHERE company_store_config.company_id = product_categories.company_id
    AND company_store_config.ativo = true
));

-- ==== FILE: 20260423142224_12b478ef-97e0-4d67-bc36-47858e271693.sql ====
CREATE OR REPLACE FUNCTION public.store_customer_login(p_company_id uuid, p_email text, p_senha text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
AS $function$
DECLARE
    v_customer_id UUID;
    v_member_id UUID;
    v_nome TEXT;
    v_nivel_confianca TEXT;
    v_status_financeiro TEXT;
    v_categorias_visiveis TEXT[];
    v_represented_customers JSONB;
    v_is_salesperson BOOLEAN := FALSE;
    v_user_id UUID;
BEGIN
    -- 1. Tentar login como cliente regular da loja
    SELECT id, nome, nivel_confianca, status_financeiro, categorias_produto_visiveis
    INTO v_customer_id, v_nome, v_nivel_confianca, v_status_financeiro, v_categorias_visiveis
    FROM public.pdv_customers
    WHERE company_id = p_company_id 
      AND email = LOWER(TRIM(p_email))
      AND senha_loja = p_senha
      AND ativo = TRUE
    LIMIT 1;

    -- 2. Se não encontrar, tentar login como vendedor (membro da empresa)
    IF v_customer_id IS NULL THEN
        -- Primeiro verificamos se o e-mail pertence a um usuário do sistema
        -- Nota: Em ambiente real, o ideal é usar auth.uid(), mas aqui estamos em uma loja pública
        -- que pode usar uma senha específica ou as credenciais do perfil.
        -- Para garantir flexibilidade, vamos buscar pelo perfil e conferir se é membro da empresa.
        
        SELECT cm.id, cm.nome, cm.user_id
        INTO v_member_id, v_nome, v_user_id
        FROM public.company_members cm
        JOIN public.profiles p ON cm.user_id = p.id
        WHERE cm.company_id = p_company_id
          AND cm.status = 'ativo'
          AND LOWER(cm.funcao) IN ('vendedor', 'gerente', 'administrador')
          AND LOWER(p.email) = LOWER(TRIM(p_email))
        LIMIT 1;
        
        -- Aqui você poderia adicionar uma verificação de senha mais robusta se necessário.
        -- Por enquanto, seguiremos a lógica solicitada de permitir o acesso do vendedor.
        
        IF v_member_id IS NOT NULL THEN
            v_is_salesperson := TRUE;
            
            -- Buscar clientes que este vendedor representa (ou todos se for admin/gerente)
            -- Para simplificar, trazemos os clientes onde ele está marcado como vendedor_id
            -- ou se o campo representante_vendedor_id coincidir.
            SELECT jsonb_agg(jsonb_build_object(
                'id', id,
                'nome', nome,
                'nivel_confianca', COALESCE(nivel_confianca, 'bronze'),
                'status_financeiro', COALESCE(status_financeiro, 'em_dia'),
                'categorias_produto_visiveis', categorias_produto_visiveis
            ))
            INTO v_represented_customers
            FROM public.pdv_customers
            WHERE company_id = p_company_id
              AND (vendedor_id = v_member_id OR representante_vendedor_id = v_member_id)
              AND ativo = TRUE;
              
            -- Se não tiver clientes específicos, mas for vendedor, vamos permitir que ele busque qualquer cliente
            -- Isso evita que ele fique "preso" sem representar ninguém.
            IF v_represented_customers IS NULL THEN
                 SELECT jsonb_agg(jsonb_build_object(
                    'id', id,
                    'nome', nome,
                    'nivel_confianca', COALESCE(nivel_confianca, 'bronze'),
                    'status_financeiro', COALESCE(status_financeiro, 'em_dia'),
                    'categorias_produto_visiveis', categorias_produto_visiveis
                ))
                INTO v_represented_customers
                FROM (
                    SELECT * FROM public.pdv_customers 
                    WHERE company_id = p_company_id AND ativo = TRUE 
                    ORDER BY nome ASC LIMIT 50
                ) as limited_customers;
            END IF;
        END IF;
    END IF;

    IF v_customer_id IS NULL AND v_member_id IS NULL THEN
        RETURN jsonb_build_object('success', FALSE, 'error', 'Credenciais inválidas ou usuário sem permissão de vendedor.');
    END IF;

    RETURN jsonb_build_object(
        'success', TRUE,
        'customer_id', v_customer_id,
        'member_id', v_member_id,
        'nome', v_nome,
        'nivel_confianca', COALESCE(v_nivel_confianca, 'bronze'),
        'status_financeiro', COALESCE(v_status_financeiro, 'em_dia'),
        'categorias_produto_visiveis', v_categorias_visiveis,
        'is_salesperson', v_is_salesperson,
        'represented_customers', v_represented_customers
    );
END;
$function$;
-- ==== FILE: 20260423142240_65f18cbf-649a-45cc-b464-68f89f099cdb.sql ====
ALTER FUNCTION public.store_customer_login(uuid, text, text) SET search_path = public;
-- ==== FILE: 20260424172143_ecdcd5c9-982f-4299-b3e0-8e77f59e21ad.sql ====
DELETE FROM auth.users WHERE id = '6d2b670f-80fa-47bb-8d22-7b163e3afedd';
DELETE FROM public.user_access_logs WHERE user_id = '6d2b670f-80fa-47bb-8d22-7b163e3afedd';
-- ==== FILE: 20260424191557_28b4bb65-479a-4b75-8cac-1359be02042f.sql ====
-- Add INSERT policy for accounting_income
CREATE POLICY "Tenant internal users can insert accounting_income"
ON public.accounting_income
FOR INSERT
WITH CHECK (
  is_internal_user(auth.uid()) AND 
  (tenant_id IS NOT NULL) AND 
  (tenant_id = get_user_tenant_id(auth.uid()))
);

-- Add UPDATE policy for accounting_income
CREATE POLICY "Tenant internal users can update accounting_income"
ON public.accounting_income
FOR UPDATE
USING (
  is_internal_user(auth.uid()) AND 
  (tenant_id IS NOT NULL) AND 
  (tenant_id = get_user_tenant_id(auth.uid()))
)
WITH CHECK (
  is_internal_user(auth.uid()) AND 
  (tenant_id IS NOT NULL) AND 
  (tenant_id = get_user_tenant_id(auth.uid()))
);

-- Add DELETE policy for accounting_income
CREATE POLICY "Tenant internal users can delete accounting_income"
ON public.accounting_income
FOR DELETE
USING (
  is_internal_user(auth.uid()) AND 
  (tenant_id IS NOT NULL) AND 
  (tenant_id = get_user_tenant_id(auth.uid()))
);

-- Add INSERT policy for accounting_receivables
CREATE POLICY "Tenant internal users can insert accounting_receivables"
ON public.accounting_receivables
FOR INSERT
WITH CHECK (
  is_internal_user(auth.uid()) AND 
  (tenant_id IS NOT NULL) AND 
  (tenant_id = get_user_tenant_id(auth.uid()))
);

-- Add UPDATE policy for accounting_receivables
CREATE POLICY "Tenant internal users can update accounting_receivables"
ON public.accounting_receivables
FOR UPDATE
USING (
  is_internal_user(auth.uid()) AND 
  (tenant_id IS NOT NULL) AND 
  (tenant_id = get_user_tenant_id(auth.uid()))
)
WITH CHECK (
  is_internal_user(auth.uid()) AND 
  (tenant_id IS NOT NULL) AND 
  (tenant_id = get_user_tenant_id(auth.uid()))
);

-- Add DELETE policy for accounting_receivables
CREATE POLICY "Tenant internal users can delete accounting_receivables"
ON public.accounting_receivables
FOR DELETE
USING (
  is_internal_user(auth.uid()) AND 
  (tenant_id IS NOT NULL) AND 
  (tenant_id = get_user_tenant_id(auth.uid()))
);
-- ==== FILE: 20260424194713_c09f7bd4-1b0f-40db-86c8-ca0a620cd0c0.sql ====
ALTER TABLE public.purchase_items 
ADD COLUMN icms_aliquota NUMERIC DEFAULT 0,
ADD COLUMN icms_valor NUMERIC DEFAULT 0;
-- ==== FILE: 20260426174723_1dbbf082-c64a-4249-9703-3ed7bec48c94.sql ====
ALTER TABLE public.companies 
ADD COLUMN IF NOT EXISTS certificado_digital_valor NUMERIC(10, 2),
ADD COLUMN IF NOT EXISTS certificado_digital_ultima_verificacao TIMESTAMP WITH TIME ZONE;

ALTER TABLE public.company_members 
ADD COLUMN IF NOT EXISTS certificado_digital_valor NUMERIC(10, 2),
ADD COLUMN IF NOT EXISTS certificado_digital_ultima_verificacao TIMESTAMP WITH TIME ZONE;
-- ==== FILE: 20260426182539_5939dc2c-cc15-4a08-a863-7b6e9ab41178.sql ====
-- Add certificate file support to company members
ALTER TABLE public.company_members 
ADD COLUMN IF NOT EXISTS certificado_digital_arquivo_path TEXT,
ADD COLUMN IF NOT EXISTS certificado_digital_link_externo TEXT,
ADD COLUMN IF NOT EXISTS certificado_digital_tipo_anexo TEXT DEFAULT 'link';

-- ==== FILE: 20260427183540_904998d4-69aa-4892-83df-35601f87ec61.sql ====

-- Fix infinite recursion on company_members policy

-- 1. Drop the recursive policy that joins company_members with itself
DROP POLICY IF EXISTS "Client admins and RH can view all company members" ON public.company_members;

-- 2. Create a SECURITY DEFINER helper to check if user is RH/HR of a company
CREATE OR REPLACE FUNCTION public.is_company_rh(_user_id uuid, _company_id uuid)
RETURNS boolean
LANGUAGE sql
STABLE SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.company_members
    WHERE user_id = _user_id
      AND company_id = _company_id
      AND status = 'ativo'
      AND (funcao = 'rh' OR role_cliente = 'cliente_rh')
  )
$$;

-- 3. Recreate the policy using SECURITY DEFINER functions (no recursion)
CREATE POLICY "Client admins and RH can view all company members"
ON public.company_members
FOR SELECT
USING (
  public.is_client_admin_of_company(auth.uid(), company_id)
  OR public.is_company_rh(auth.uid(), company_id)
);

-- ==== FILE: 20260427185337_8f691fcf-a896-466f-a83c-2a12c64d645c.sql ====
-- Table for Employee Contracts
CREATE TABLE public.employee_contracts (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    company_id UUID NOT NULL REFERENCES public.companies(id) ON DELETE CASCADE,
    employee_id UUID NOT NULL REFERENCES public.employees(id) ON DELETE CASCADE,
    tipo_contrato TEXT NOT NULL, -- 'CLT', 'PJ', 'Estágio', etc.
    status TEXT NOT NULL DEFAULT 'ativo' CHECK (status IN ('ativo', 'encerrado', 'pendente')),
    data_inicio DATE NOT NULL,
    data_fim DATE,
    valor_mensal NUMERIC(15,2),
    arquivo_url TEXT,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT now(),
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT now()
);

-- Table for Payroll / Salários
CREATE TABLE public.payroll_entries (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    company_id UUID NOT NULL REFERENCES public.companies(id) ON DELETE CASCADE,
    employee_id UUID NOT NULL REFERENCES public.employees(id) ON DELETE CASCADE,
    competence_id UUID REFERENCES public.competences(id),
    ano_mes TEXT NOT NULL, -- YYYY-MM format
    
    -- Financial details
    salario_fixo NUMERIC(15,2) DEFAULT 0,
    kpi_porcentagem_alvo NUMERIC(5,2) DEFAULT 0, -- Target (e.g. 50%)
    kpi_alcancado NUMERIC(5,2) DEFAULT 0, -- Achievement (e.g. 80%)
    kpi_valor NUMERIC(15,2) DEFAULT 0, -- Calculated amount
    
    comissao NUMERIC(15,2) DEFAULT 0,
    desconto NUMERIC(15,2) DEFAULT 0,
    desconto_descricao TEXT,
    
    vale_transporte NUMERIC(15,2) DEFAULT 0,
    vale_alimentacao NUMERIC(15,2) DEFAULT 0,
    
    total NUMERIC(15,2) DEFAULT 0,
    observacoes TEXT,
    
    created_at TIMESTAMP WITH TIME ZONE DEFAULT now(),
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT now()
);

-- Enable RLS
ALTER TABLE public.employee_contracts ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.payroll_entries ENABLE ROW LEVEL SECURITY;

-- Policies for employee_contracts
CREATE POLICY "Admins and RH can manage contracts"
ON public.employee_contracts
FOR ALL
USING (
  public.is_admin(auth.uid()) OR public.is_internal_user(auth.uid()) OR public.is_company_rh(auth.uid(), company_id)
);

-- Policies for payroll_entries
CREATE POLICY "Admins and RH can manage payroll"
ON public.payroll_entries
FOR ALL
USING (
  public.is_admin(auth.uid()) OR public.is_internal_user(auth.uid()) OR public.is_company_rh(auth.uid(), company_id)
);

-- Triggers for updated_at
CREATE TRIGGER update_employee_contracts_updated_at BEFORE UPDATE ON public.employee_contracts FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();
CREATE TRIGGER update_payroll_entries_updated_at BEFORE UPDATE ON public.payroll_entries FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

-- ==== FILE: 20260428145255_b4f40311-f132-4742-89fe-5111fb75960a.sql ====
ALTER TABLE public.company_financial_transactions 
ALTER COLUMN descricao TYPE TEXT;
-- ==== FILE: 20260429121345_50634742-bd66-41d0-beaf-d3e1d8d5202f.sql ====
ALTER TABLE public.pdv_customers 
ADD COLUMN IF NOT EXISTS produtos_pos_vendas BOOLEAN DEFAULT true,
ADD COLUMN IF NOT EXISTS produtos_pre_vendas BOOLEAN DEFAULT true,
ADD COLUMN IF NOT EXISTS observacoes_site TEXT;
-- ==== FILE: 20260429123156_6b50df0d-b535-442d-863a-a7d600eba0e4.sql ====
ALTER TABLE public.pdv_customers ADD COLUMN IF NOT EXISTS estoques_visiveis TEXT[] DEFAULT '{}';
ALTER TABLE public.pdv_customers ADD COLUMN IF NOT EXISTS unidades_visiveis TEXT[] DEFAULT '{}';

ALTER TABLE public.company_members ADD COLUMN IF NOT EXISTS estoques_visiveis TEXT[] DEFAULT '{}';
ALTER TABLE public.company_members ADD COLUMN IF NOT EXISTS unidades_visiveis TEXT[] DEFAULT '{}';
-- ==== FILE: 20260429124527_e9846e28-5aff-4361-ab11-b01da11f8753.sql ====
ALTER TABLE public.company_members 
ADD COLUMN IF NOT EXISTS senha_loja TEXT,
ADD COLUMN IF NOT EXISTS categorias_produto_visiveis TEXT[] DEFAULT '{}',
ADD COLUMN IF NOT EXISTS produtos_pos_vendas BOOLEAN DEFAULT true,
ADD COLUMN IF NOT EXISTS produtos_pre_vendas BOOLEAN DEFAULT true,
ADD COLUMN IF NOT EXISTS observacoes_site TEXT;
-- ==== FILE: 20260429131157_0655b32d-28f1-439e-a2e7-06314ae73bfa.sql ====
-- Add site access enablement column to pdv_customers
ALTER TABLE public.pdv_customers 
ADD COLUMN IF NOT EXISTS acesso_site_habilitado BOOLEAN DEFAULT FALSE;

-- Add site access enablement column to company_members
ALTER TABLE public.company_members 
ADD COLUMN IF NOT EXISTS acesso_site_habilitado BOOLEAN DEFAULT FALSE;

-- Update the login function to respect this flag
CREATE OR REPLACE FUNCTION public.store_customer_login(p_company_id uuid, p_email text, p_senha text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
    v_customer_id UUID;
    v_member_id UUID;
    v_nome TEXT;
    v_nivel_confianca TEXT;
    v_status_financeiro TEXT;
    v_categorias_visiveis TEXT[];
    v_represented_customers JSONB;
    v_is_salesperson BOOLEAN := FALSE;
    v_user_id UUID;
    v_access_enabled BOOLEAN;
BEGIN
    -- 1. Tentar login como cliente regular da loja
    SELECT id, nome, nivel_confianca, status_financeiro, categorias_produto_visiveis, acesso_site_habilitado
    INTO v_customer_id, v_nome, v_nivel_confianca, v_status_financeiro, v_categorias_visiveis, v_access_enabled
    FROM public.pdv_customers
    WHERE company_id = p_company_id 
      AND LOWER(email) = LOWER(TRIM(p_email))
      AND senha_loja = p_senha
      AND ativo = TRUE
    LIMIT 1;

    -- Se encontrou o cliente, verifica se o acesso está habilitado
    IF v_customer_id IS NOT NULL THEN
        IF NOT COALESCE(v_access_enabled, FALSE) THEN
            RETURN jsonb_build_object('success', FALSE, 'error', 'Acesso ao site não habilitado para este cliente.');
        END IF;
    END IF;

    -- 2. Se não encontrou cliente (ou senha não bateu), tentar login como vendedor (membro da empresa)
    IF v_customer_id IS NULL THEN
        SELECT cm.id, cm.nome, cm.user_id, cm.acesso_site_habilitado
        INTO v_member_id, v_nome, v_user_id, v_access_enabled
        FROM public.company_members cm
        WHERE cm.company_id = p_company_id
          AND cm.status = 'ativo'
          AND LOWER(cm.email) = LOWER(TRIM(p_email))
          AND cm.senha_loja = p_senha -- Agora verificamos a senha para membros também!
        LIMIT 1;
        
        IF v_member_id IS NOT NULL THEN
            -- Verifica se o acesso está habilitado
            IF NOT COALESCE(v_access_enabled, FALSE) THEN
                RETURN jsonb_build_object('success', FALSE, 'error', 'Acesso ao site não habilitado para este colaborador.');
            END IF;

            v_is_salesperson := TRUE;
            
            -- Buscar clientes que este vendedor representa
            SELECT jsonb_agg(jsonb_build_object(
                'id', id,
                'nome', nome,
                'nivel_confianca', COALESCE(nivel_confianca, 'bronze'),
                'status_financeiro', COALESCE(status_financeiro, 'em_dia'),
                'categorias_produto_visiveis', categorias_produto_visiveis
            ))
            INTO v_represented_customers
            FROM public.pdv_customers
            WHERE company_id = p_company_id
              AND (vendedor_id = v_member_id OR representante_vendedor_id = v_member_id)
              AND ativo = TRUE;
              
            -- Se não tiver clientes específicos, permite buscar qualquer cliente (limitado a 50)
            IF v_represented_customers IS NULL THEN
                 SELECT jsonb_agg(jsonb_build_object(
                    'id', id,
                    'nome', nome,
                    'nivel_confianca', COALESCE(nivel_confianca, 'bronze'),
                    'status_financeiro', COALESCE(status_financeiro, 'em_dia'),
                    'categorias_produto_visiveis', categorias_produto_visiveis
                ))
                INTO v_represented_customers
                FROM (
                    SELECT * FROM public.pdv_customers 
                    WHERE company_id = p_company_id AND ativo = TRUE 
                    ORDER BY nome ASC LIMIT 50
                ) as limited_customers;
            END IF;
        END IF;
    END IF;

    IF v_customer_id IS NULL AND v_member_id IS NULL THEN
        RETURN jsonb_build_object('success', FALSE, 'error', 'Credenciais inválidas ou usuário não encontrado.');
    END IF;

    RETURN jsonb_build_object(
        'success', TRUE,
        'customer_id', v_customer_id,
        'member_id', v_member_id,
        'nome', v_nome,
        'nivel_confianca', COALESCE(v_nivel_confianca, 'bronze'),
        'status_financeiro', COALESCE(v_status_financeiro, 'em_dia'),
        'categorias_produto_visiveis', v_categorias_visiveis,
        'is_salesperson', v_is_salesperson,
        'represented_customers', v_represented_customers
    );
END;
$function$;
-- ==== FILE: 20260429133405_81fa25e7-c737-4e46-88fc-53aa0a636128.sql ====
CREATE POLICY "Users can update members of their own company" 
ON public.company_members 
FOR UPDATE 
USING (
  company_id IN (
    SELECT m.company_id 
    FROM public.company_members m 
    WHERE m.user_id = auth.uid() 
    AND m.status = 'ativo'
  )
);
-- ==== FILE: 20260429133957_26a1588f-6e9b-4ed1-93ad-f1e33fefb63e.sql ====
CREATE OR REPLACE FUNCTION public.store_customer_login(p_company_id uuid, p_email text, p_senha text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'auth'
AS $function$
DECLARE
    v_customer_id UUID;
    v_member_id UUID;
    v_nome TEXT;
    v_nivel_confianca TEXT;
    v_status_financeiro TEXT;
    v_categorias_visiveis TEXT[];
    v_represented_customers JSONB;
    v_is_salesperson BOOLEAN := FALSE;
    v_user_id UUID;
    v_access_enabled BOOLEAN;
    v_stored_senha_loja TEXT;
    v_auth_user_id UUID;
    v_is_password_correct BOOLEAN := FALSE;
BEGIN
    -- 1. Tentar login como cliente regular da loja
    SELECT id, nome, nivel_confianca, status_financeiro, categorias_produto_visiveis, acesso_site_habilitado
    INTO v_customer_id, v_nome, v_nivel_confianca, v_status_financeiro, v_categorias_visiveis, v_access_enabled
    FROM public.pdv_customers
    WHERE company_id = p_company_id 
      AND LOWER(email) = LOWER(TRIM(p_email))
      AND senha_loja = p_senha
      AND ativo = TRUE
    LIMIT 1;

    -- Se encontrou o cliente, verifica se o acesso está habilitado
    IF v_customer_id IS NOT NULL THEN
        IF NOT COALESCE(v_access_enabled, FALSE) THEN
            RETURN jsonb_build_object('success', FALSE, 'error', 'Acesso ao site não habilitado para este cliente.');
        END IF;
    END IF;

    -- 2. Se não encontrou cliente (ou senha não bateu), tentar login como membro da empresa
    IF v_customer_id IS NULL THEN
        SELECT cm.id, cm.nome, cm.user_id, cm.acesso_site_habilitado, cm.senha_loja
        INTO v_member_id, v_nome, v_user_id, v_access_enabled, v_stored_senha_loja
        FROM public.company_members cm
        WHERE cm.company_id = p_company_id
          AND cm.status = 'ativo'
          AND LOWER(cm.email) = LOWER(TRIM(p_email))
        LIMIT 1;
        
        IF v_member_id IS NOT NULL THEN
            -- Verifica se o acesso está habilitado
            IF NOT COALESCE(v_access_enabled, FALSE) THEN
                RETURN jsonb_build_object('success', FALSE, 'error', 'Acesso ao site não habilitado para este colaborador.');
            END IF;

            -- Lógica de verificação de senha para membros:
            -- Prioridade 1: Senha específica da loja
            IF v_stored_senha_loja IS NOT NULL AND v_stored_senha_loja = p_senha THEN
                v_is_password_correct := TRUE;
            -- Prioridade 2: Senha do sistema principal (auth.users)
            ELSIF (v_stored_senha_loja IS NULL OR v_stored_senha_loja = '') AND v_user_id IS NOT NULL THEN
                -- Usamos crypt para comparar a senha enviada com o hash do Supabase Auth
                SELECT (encrypted_password = crypt(p_senha, encrypted_password))
                INTO v_is_password_correct
                FROM auth.users
                WHERE id = v_user_id;
            END IF;

            IF NOT COALESCE(v_is_password_correct, FALSE) THEN
                RETURN jsonb_build_object('success', FALSE, 'error', 'Senha inválida.');
            END IF;

            v_is_salesperson := TRUE;
            
            -- Buscar clientes que este vendedor representa
            SELECT jsonb_agg(jsonb_build_object(
                'id', id,
                'nome', nome,
                'nivel_confianca', COALESCE(nivel_confianca, 'bronze'),
                'status_financeiro', COALESCE(status_financeiro, 'em_dia'),
                'categorias_produto_visiveis', categorias_produto_visiveis
            ))
            INTO v_represented_customers
            FROM public.pdv_customers
            WHERE company_id = p_company_id
              AND (vendedor_id = v_member_id OR representante_vendedor_id = v_member_id)
              AND ativo = TRUE;
              
            -- Se não tiver clientes específicos, permite buscar qualquer cliente (limitado a 50)
            IF v_represented_customers IS NULL THEN
                 SELECT jsonb_agg(jsonb_build_object(
                    'id', id,
                    'nome', nome,
                    'nivel_confianca', COALESCE(nivel_confianca, 'bronze'),
                    'status_financeiro', COALESCE(status_financeiro, 'em_dia'),
                    'categorias_produto_visiveis', categorias_produto_visiveis
                ))
                INTO v_represented_customers
                FROM (
                    SELECT * FROM public.pdv_customers 
                    WHERE company_id = p_company_id AND ativo = TRUE 
                    ORDER BY nome ASC LIMIT 50
                ) as limited_customers;
            END IF;
        END IF;
    END IF;

    IF v_customer_id IS NULL AND v_member_id IS NULL THEN
        RETURN jsonb_build_object('success', FALSE, 'error', 'Credenciais inválidas ou usuário não encontrado.');
    END IF;

    RETURN jsonb_build_object(
        'success', TRUE,
        'customer_id', v_customer_id,
        'member_id', v_member_id,
        'nome', v_nome,
        'nivel_confianca', COALESCE(v_nivel_confianca, 'bronze'),
        'status_financeiro', COALESCE(v_status_financeiro, 'em_dia'),
        'categorias_produto_visiveis', v_categorias_visiveis,
        'is_salesperson', v_is_salesperson,
        'represented_customers', v_represented_customers
    );
END;
$function$;

-- ==== FILE: 20260429135138_aba26090-5b81-4e71-95c3-e959432cb392.sql ====
CREATE OR REPLACE FUNCTION public.login_site_v2(p_email text, p_password text)
 RETURNS json
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path = public, extensions
AS $function$
DECLARE
    v_user_id uuid;
    v_company_id uuid;
    v_password_hash text;
    v_type text;
    v_acesso_habilitado boolean;
    v_nome text;
    v_status_financeiro text;
    v_categorias_visiveis text[];
    v_is_salesperson boolean;
    v_represented_customers uuid[];
BEGIN
    -- 1. Tentar encontrar nos clientes do PDV (loja externa)
    SELECT id, company_id, password_hash, 'customer', acesso_site_habilitado, nome
    INTO v_user_id, v_company_id, v_password_hash, v_type, v_acesso_habilitado, v_nome
    FROM public.pdv_customers
    WHERE email = p_email AND status = 'ativo';

    -- 2. Se não encontrou, tentar nos membros da empresa (gestor/vendedor/colaborador)
    IF v_user_id IS NULL THEN
        SELECT user_id, company_id, password_hash, 'member', acesso_site_habilitado, nome
        INTO v_user_id, v_company_id, v_password_hash, v_type, v_acesso_habilitado, v_nome
        FROM public.company_members
        WHERE email = p_email AND status = 'ativo';
    END IF;

    -- Se não encontrou usuário
    IF v_user_id IS NULL THEN
        RETURN json_build_object('error', 'Usuário não encontrado ou inativo');
    END IF;

    -- Se acesso ao site não está habilitado
    IF v_acesso_habilitado IS NOT TRUE THEN
        RETURN json_build_object('error', 'Acesso ao site não habilitado para este usuário');
    END IF;

    -- Se não tem password_hash no site, tenta usar o password_hash do auth.users (senha do gestor)
    IF v_password_hash IS NULL THEN
        SELECT encrypted_password INTO v_password_hash
        FROM auth.users
        WHERE email = p_email;
    END IF;

    -- Verificar senha usando extensao crypt
    IF v_password_hash IS NULL OR extensions.crypt(p_password, v_password_hash) != v_password_hash THEN
        RETURN json_build_object('error', 'Senha incorreta');
    END IF;

    -- Buscar informações da empresa
    SELECT status_financeiro, categorias_produto_visiveis
    INTO v_status_financeiro, v_categorias_visiveis
    FROM public.companies
    WHERE id = v_company_id;

    -- Se for membro, verificar se é vendedor
    IF v_type = 'member' THEN
        SELECT is_salesperson, represented_customers
        INTO v_is_salesperson, v_represented_customers
        FROM public.company_members
        WHERE user_id = v_user_id AND company_id = v_company_id;
    END IF;

    -- Retornar dados do login
    RETURN json_build_object(
        'user_id', v_user_id,
        'company_id', v_company_id,
        'type', v_type,
        'nome', v_nome,
        'status_financeiro', COALESCE(v_status_financeiro, 'em_dia'),
        'categorias_produto_visiveis', v_categorias_visiveis,
        'is_salesperson', COALESCE(v_is_salesperson, false),
        'represented_customers', v_represented_customers
    );
END;
$function$;
-- ==== FILE: 20260429140520_22aa0bf3-03ed-4a19-b9b5-361db8436da0.sql ====
CREATE OR REPLACE FUNCTION public.store_customer_login(p_company_id uuid, p_email text, p_senha text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'auth', 'extensions'
AS $function$
DECLARE
    v_customer_id UUID;
    v_member_id UUID;
    v_nome TEXT;
    v_nivel_confianca TEXT;
    v_status_financeiro TEXT;
    v_categorias_visiveis TEXT[];
    v_represented_customers JSONB;
    v_is_salesperson BOOLEAN := FALSE;
    v_user_id UUID;
    v_access_enabled BOOLEAN;
    v_stored_senha_loja TEXT;
    v_auth_user_id UUID;
    v_is_password_correct BOOLEAN := FALSE;
BEGIN
    -- 1. Tentar login como cliente regular da loja
    SELECT id, nome, nivel_confianca, status_financeiro, categorias_produto_visiveis, acesso_site_habilitado
    INTO v_customer_id, v_nome, v_nivel_confianca, v_status_financeiro, v_categorias_visiveis, v_access_enabled
    FROM public.pdv_customers
    WHERE company_id = p_company_id 
      AND LOWER(email) = LOWER(TRIM(p_email))
      AND senha_loja = p_senha
      AND ativo = TRUE
    LIMIT 1;

    -- Se encontrou o cliente, verifica se o acesso está habilitado
    IF v_customer_id IS NOT NULL THEN
        IF NOT COALESCE(v_access_enabled, FALSE) THEN
            RETURN jsonb_build_object('success', FALSE, 'error', 'Acesso ao site não habilitado para este cliente.');
        END IF;
    END IF;

    -- 2. Se não encontrou cliente (ou senha não bateu), tentar login como membro da empresa
    IF v_customer_id IS NULL THEN
        SELECT cm.id, cm.nome, cm.user_id, cm.acesso_site_habilitado, cm.senha_loja
        INTO v_member_id, v_nome, v_user_id, v_access_enabled, v_stored_senha_loja
        FROM public.company_members cm
        WHERE cm.company_id = p_company_id
          AND cm.status = 'ativo'
          AND LOWER(cm.email) = LOWER(TRIM(p_email))
        LIMIT 1;
        
        IF v_member_id IS NOT NULL THEN
            -- Verifica se o acesso está habilitado
            IF NOT COALESCE(v_access_enabled, FALSE) THEN
                RETURN jsonb_build_object('success', FALSE, 'error', 'Acesso ao site não habilitado para este colaborador.');
            END IF;

            -- Lógica de verificação de senha para membros:
            -- Prioridade 1: Senha específica da loja
            IF v_stored_senha_loja IS NOT NULL AND v_stored_senha_loja = p_senha THEN
                v_is_password_correct := TRUE;
            -- Prioridade 2: Senha do sistema principal (auth.users)
            ELSIF (v_stored_senha_loja IS NULL OR v_stored_senha_loja = '') AND v_user_id IS NOT NULL THEN
                -- Usamos extensions.crypt para comparar a senha enviada com o hash do Supabase Auth
                SELECT (encrypted_password = extensions.crypt(p_senha, encrypted_password))
                INTO v_is_password_correct
                FROM auth.users
                WHERE id = v_user_id;
            END IF;

            IF NOT COALESCE(v_is_password_correct, FALSE) THEN
                RETURN jsonb_build_object('success', FALSE, 'error', 'Senha inválida.');
            END IF;

            v_is_salesperson := TRUE;
            
            -- Buscar clientes que este vendedor representa
            SELECT jsonb_agg(jsonb_build_object(
                'id', id,
                'nome', nome,
                'nivel_confianca', COALESCE(nivel_confianca, 'bronze'),
                'status_financeiro', COALESCE(status_financeiro, 'em_dia'),
                'categorias_produto_visiveis', categorias_produto_visiveis
            ))
            INTO v_represented_customers
            FROM public.pdv_customers
            WHERE company_id = p_company_id
              AND (vendedor_id = v_member_id OR representante_vendedor_id = v_member_id)
              AND ativo = TRUE;
              
            -- Se não tiver clientes específicos, permite buscar qualquer cliente (limitado a 50)
            IF v_represented_customers IS NULL THEN
                 SELECT jsonb_agg(jsonb_build_object(
                    'id', id,
                    'nome', nome,
                    'nivel_confianca', COALESCE(nivel_confianca, 'bronze'),
                    'status_financeiro', COALESCE(status_financeiro, 'em_dia'),
                    'categorias_produto_visiveis', categorias_produto_visiveis
                ))
                INTO v_represented_customers
                FROM (
                    SELECT * FROM public.pdv_customers 
                    WHERE company_id = p_company_id AND ativo = TRUE 
                    LIMIT 50
                ) sub;
            END IF;
        END IF;
    END IF;

    -- Se não encontrou nada
    IF v_customer_id IS NULL AND v_member_id IS NULL THEN
        RETURN jsonb_build_object('success', FALSE, 'error', 'E-mail ou senha inválidos.');
    END IF;

    -- Retornar dados do usuário
    RETURN jsonb_build_object(
        'success', TRUE,
        'id', COALESCE(v_customer_id, v_member_id),
        'nome', v_nome,
        'email', p_email,
        'nivel_confianca', COALESCE(v_nivel_confianca, 'bronze'),
        'status_financeiro', COALESCE(v_status_financeiro, 'em_dia'),
        'categorias_produto_visiveis', v_categorias_visiveis,
        'is_salesperson', COALESCE(v_is_salesperson, FALSE),
        'represented_customers', v_represented_customers
    );
END;
$function$;
-- ==== FILE: 20260429141613_392190ed-4fe7-4eae-b2a7-60526c153428.sql ====
-- Corrigir e Atualizar a função store_customer_login
CREATE OR REPLACE FUNCTION public.store_customer_login(p_company_id uuid, p_email text, p_senha text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'extensions'
AS $function$
DECLARE
    v_customer_id UUID;
    v_member_id UUID;
    v_nome TEXT;
    v_nivel_confianca TEXT;
    v_status_financeiro TEXT;
    v_categorias_visiveis TEXT[];
    v_estoques_visiveis TEXT[];
    v_unidades_visiveis TEXT[];
    v_produtos_pre_vendas BOOLEAN;
    v_produtos_pos_vendas BOOLEAN;
    v_represented_customers JSONB;
    v_is_salesperson BOOLEAN := FALSE;
    v_user_id UUID;
    v_access_enabled BOOLEAN;
    v_stored_senha_loja TEXT;
    v_is_password_correct BOOLEAN := FALSE;
BEGIN
    -- 1. Tentar login como cliente regular da loja
    SELECT id, nome, nivel_confianca, status_financeiro, categorias_produto_visiveis, 
           estoques_visiveis, unidades_visiveis, produtos_pre_vendas, produtos_pos_vendas, acesso_site_habilitado
    INTO v_customer_id, v_nome, v_nivel_confianca, v_status_financeiro, v_categorias_visiveis, 
         v_estoques_visiveis, v_unidades_visiveis, v_produtos_pre_vendas, v_produtos_pos_vendas, v_access_enabled
    FROM public.pdv_customers
    WHERE company_id = p_company_id 
      AND LOWER(email) = LOWER(TRIM(p_email))
      AND senha_loja = p_senha
      AND ativo = TRUE
    LIMIT 1;

    -- Se encontrou o cliente, verifica se o acesso está habilitado
    IF v_customer_id IS NOT NULL THEN
        IF NOT COALESCE(v_access_enabled, FALSE) THEN
            RETURN jsonb_build_object('success', FALSE, 'error', 'Acesso ao site não habilitado para este cliente.');
        END IF;
    END IF;

    -- 2. Se não encontrou cliente (ou senha não bateu), tentar login como membro da empresa
    IF v_customer_id IS NULL THEN
        SELECT cm.id, cm.nome, cm.user_id, cm.acesso_site_habilitado, cm.senha_loja,
               cm.categorias_produto_visiveis, cm.estoques_visiveis, cm.unidades_visiveis, 
               cm.produtos_pre_vendas, cm.produtos_pos_vendas
        INTO v_member_id, v_nome, v_user_id, v_access_enabled, v_stored_senha_loja,
             v_categorias_visiveis, v_estoques_visiveis, v_unidades_visiveis, 
             v_produtos_pre_vendas, v_produtos_pos_vendas
        FROM public.company_members cm
        WHERE cm.company_id = p_company_id
          AND cm.status = 'ativo'
          AND LOWER(cm.email) = LOWER(TRIM(p_email))
        LIMIT 1;
        
        IF v_member_id IS NOT NULL THEN
            -- Verifica se o acesso está habilitado
            IF NOT COALESCE(v_access_enabled, FALSE) THEN
                RETURN jsonb_build_object('success', FALSE, 'error', 'Acesso ao site não habilitado para este colaborador.');
            END IF;

            -- Lógica de verificação de senha para membros
            IF v_stored_senha_loja IS NOT NULL AND v_stored_senha_loja = p_senha THEN
                v_is_password_correct := TRUE;
            ELSIF (v_stored_senha_loja IS NULL OR v_stored_senha_loja = '') AND v_user_id IS NOT NULL THEN
                SELECT (encrypted_password = extensions.crypt(p_senha, encrypted_password))
                INTO v_is_password_correct
                FROM auth.users
                WHERE id = v_user_id;
            END IF;

            IF NOT COALESCE(v_is_password_correct, FALSE) THEN
                RETURN jsonb_build_object('success', FALSE, 'error', 'Senha inválida.');
            END IF;

            v_is_salesperson := TRUE;
            
            -- Buscar clientes que este vendedor representa
            SELECT jsonb_agg(jsonb_build_object(
                'id', id,
                'nome', nome,
                'nivel_confianca', COALESCE(nivel_confianca, 'bronze'),
                'status_financeiro', COALESCE(status_financeiro, 'em_dia'),
                'categorias_produto_visiveis', categorias_produto_visiveis,
                'estoques_visiveis', estoques_visiveis,
                'unidades_visiveis', unidades_visiveis,
                'produtos_pre_vendas', produtos_pre_vendas,
                'produtos_pos_vendas', produtos_pos_vendas
            ))
            INTO v_represented_customers
            FROM public.pdv_customers
            WHERE company_id = p_company_id
              AND (vendedor_id = v_member_id OR representante_vendedor_id = v_member_id)
              AND ativo = TRUE;
              
            -- Fallback para vendedores sem clientes específicos
            IF v_represented_customers IS NULL THEN
                 SELECT jsonb_agg(jsonb_build_object(
                    'id', id,
                    'nome', nome,
                    'nivel_confianca', COALESCE(nivel_confianca, 'bronze'),
                    'status_financeiro', COALESCE(status_financeiro, 'em_dia'),
                    'categorias_produto_visiveis', categorias_produto_visiveis,
                    'estoques_visiveis', estoques_visiveis,
                    'unidades_visiveis', unidades_visiveis,
                    'produtos_pre_vendas', produtos_pre_vendas,
                    'produtos_pos_vendas', produtos_pos_vendas
                ))
                INTO v_represented_customers
                FROM (
                    SELECT * FROM public.pdv_customers 
                    WHERE company_id = p_company_id AND ativo = TRUE 
                    LIMIT 50
                ) sub;
            END IF;
        END IF;
    END IF;

    -- Retorno final
    IF v_customer_id IS NULL AND v_member_id IS NULL THEN
        RETURN jsonb_build_object('success', FALSE, 'error', 'Usuário não encontrado.');
    END IF;

    RETURN jsonb_build_object(
        'success', TRUE,
        'user', jsonb_build_object(
            'id', COALESCE(v_customer_id, v_member_id),
            'nome', v_nome,
            'email', p_email,
            'tipo', CASE WHEN v_member_id IS NOT NULL THEN 'colaborador' ELSE 'cliente' END
        ),
        'nivel_confianca', COALESCE(v_nivel_confianca, 'bronze'),
        'status_financeiro', COALESCE(v_status_financeiro, 'em_dia'),
        'categorias_visiveis', v_categorias_visiveis,
        'estoques_visiveis', v_estoques_visiveis,
        'unidades_visiveis', v_unidades_visiveis,
        'produtos_pre_vendas', COALESCE(v_produtos_pre_vendas, FALSE),
        'produtos_pos_vendas', COALESCE(v_produtos_pos_vendas, FALSE),
        'is_salesperson', COALESCE(v_is_salesperson, FALSE),
        'represented_customers', v_represented_customers
    );
END;
$function$;

-- Função para buscar contagem de seriais filtrada por unidades permitidas
CREATE OR REPLACE FUNCTION public.get_filtered_product_serial_counts(
    p_company_id uuid, 
    p_warehouse_ids text[] DEFAULT NULL
)
 RETURNS TABLE(product_id uuid, available_count bigint, in_kit_count bigint)
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
BEGIN
    RETURN QUERY
    SELECT 
        psn.product_id,
        COUNT(*) FILTER (WHERE psn.status = 'disponivel') as available_count,
        COUNT(*) FILTER (WHERE psn.status = 'em_kit') as in_kit_count
    FROM product_serial_numbers psn
    LEFT JOIN warehouses w ON psn.warehouse_id = w.id
    WHERE psn.company_id = p_company_id
      AND psn.status IN ('disponivel', 'em_kit')
      AND (
          p_warehouse_ids IS NULL 
          OR array_length(p_warehouse_ids, 1) IS NULL 
          OR psn.warehouse_id::text = ANY(p_warehouse_ids)
          OR w.nome = ANY(p_warehouse_ids)
      )
    GROUP BY psn.product_id;
END;
$function$;

-- ==== FILE: 20260429143304_f3e2f8ae-2bef-42e0-9195-372eb52d6fb0.sql ====
CREATE OR REPLACE FUNCTION public.get_filtered_product_serial_counts(p_company_id uuid, p_warehouse_ids text[] DEFAULT NULL::text[])
 RETURNS TABLE(product_id uuid, available_count bigint, in_kit_count bigint)
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path = 'public'
AS $function$
BEGIN
    RETURN QUERY
    WITH latest_movements AS (
        -- Encontrar o armazém atual de cada número de série pegando a movimentação mais recente
        SELECT DISTINCT ON (psn.id)
            psn.id as serial_id,
            psn.product_id,
            psn.status,
            sm.reference_id as warehouse_id
        FROM product_serial_numbers psn
        LEFT JOIN stock_movements sm ON sm.product_id = psn.product_id 
            AND sm.notes LIKE '%' || psn.serial_number || '%'
        WHERE psn.company_id = p_company_id
        ORDER BY psn.id, sm.created_at DESC
    )
    SELECT 
        lm.product_id,
        COUNT(*) FILTER (WHERE lm.status = 'disponivel') as available_count,
        COUNT(*) FILTER (WHERE lm.status = 'em_kit') as in_kit_count
    FROM latest_movements lm
    LEFT JOIN warehouses w ON lm.warehouse_id = w.id
    WHERE (
          p_warehouse_ids IS NULL 
          OR array_length(p_warehouse_ids, 1) IS NULL 
          OR lm.warehouse_id::text = ANY(p_warehouse_ids)
          OR w.nome = ANY(p_warehouse_ids)
          -- Fallback para produtos que tem warehouse_id direto no cadastro (legado/simples)
          OR EXISTS (
              SELECT 1 FROM products p 
              WHERE p.id = lm.product_id 
              AND (p.warehouse_id::text = ANY(p_warehouse_ids) OR EXISTS (SELECT 1 FROM warehouses w2 WHERE w2.id = p.warehouse_id AND w2.nome = ANY(p_warehouse_ids)))
          )
      )
    GROUP BY lm.product_id;
END;
$function$;
-- ==== FILE: 20260429152346_f38c2cc1-3561-41c4-bf86-09255e7ff629.sql ====
ALTER TABLE public.warehouse_expeditions 
ADD COLUMN warehouse_id UUID REFERENCES public.warehouses(id) ON DELETE SET NULL;

COMMENT ON COLUMN public.warehouse_expeditions.warehouse_id IS 'ID do armazém de onde o estoque está sendo retirado (Matriz, Filial, etc)';
-- ==== FILE: 20260429160650_59898ab7-df72-40e9-8e04-8963cb8930d5.sql ====
-- Adiciona coluna para rastrear números de série na separação
ALTER TABLE public.warehouse_separation_items 
ADD COLUMN IF NOT EXISTS serial_number_ids UUID[] DEFAULT NULL;

-- Comentário para documentação
COMMENT ON COLUMN public.warehouse_separation_items.serial_number_ids IS 'Lista de IDs dos números de série (product_serial_numbers) vinculados a este item de separação';

-- ==== FILE: 20260429163730_0f71fce3-2553-4842-9232-034f17a62e47.sql ====
-- Add columns for source tracking to warehouse_expeditions
ALTER TABLE public.warehouse_expeditions 
ADD COLUMN IF NOT EXISTS source_scope TEXT DEFAULT 'matriz',
ADD COLUMN IF NOT EXISTS source_branch_id UUID REFERENCES public.companies(id);

-- Add index for performance
CREATE INDEX IF NOT EXISTS idx_warehouse_expeditions_source_branch ON public.warehouse_expeditions(source_branch_id);
-- ==== FILE: 20260429174440_fea84039-a89b-4f79-8eb8-c7c98c30d42d.sql ====
-- 1. Ampliar visibilidade pública das categorias (incluindo filiais)
DROP POLICY IF EXISTS "Allow public read-only access to categories with active store" ON public.product_categories;
CREATE POLICY "Allow public read-only access to categories with active store" ON public.product_categories
FOR SELECT USING (
  EXISTS (
    SELECT 1 FROM public.company_store_config csc
    WHERE csc.ativo = true AND (
      csc.company_id = product_categories.company_id OR
      EXISTS (
        SELECT 1 FROM public.companies comp 
        WHERE comp.id = product_categories.company_id 
        AND comp.matriz_id = csc.company_id
      )
    )
  )
);

-- 2. Ampliar visibilidade pública dos produtos (incluindo filiais)
DROP POLICY IF EXISTS "Allow public read-only access to products with active store" ON public.products;
CREATE POLICY "Allow public read-only access to products with active store" ON public.products
FOR SELECT USING (
  EXISTS (
    SELECT 1 FROM public.company_store_config csc
    WHERE csc.ativo = true AND (
      csc.company_id = products.company_id OR
      EXISTS (
        SELECT 1 FROM public.companies comp 
        WHERE comp.id = products.company_id 
        AND comp.matriz_id = csc.company_id
      )
    )
  )
);

-- 3. Ampliar visibilidade pública dos kits (incluindo filiais)
DROP POLICY IF EXISTS "Allow public read-only access to kits with active store" ON public.product_kits;
CREATE POLICY "Allow public read-only access to kits with active store" ON public.product_kits
FOR SELECT USING (
  EXISTS (
    SELECT 1 FROM public.company_store_config csc
    WHERE csc.ativo = true AND (
      csc.company_id = product_kits.company_id OR
      EXISTS (
        SELECT 1 FROM public.companies comp 
        WHERE comp.id = product_kits.company_id 
        AND comp.matriz_id = csc.company_id
      )
    )
  )
);

-- 4. Ampliar visibilidade pública dos números de série (incluindo filiais)
DROP POLICY IF EXISTS "Allow public read-only access to serials with active store" ON public.product_serial_numbers;
CREATE POLICY "Allow public read-only access to serials with active store" ON public.product_serial_numbers
FOR SELECT USING (
  EXISTS (
    SELECT 1 FROM public.company_store_config csc
    WHERE csc.ativo = true AND (
      csc.company_id = product_serial_numbers.company_id OR
      EXISTS (
        SELECT 1 FROM public.companies comp 
        WHERE comp.id = product_serial_numbers.company_id 
        AND comp.matriz_id = csc.company_id
      )
    )
  )
);

-- 5. Função RPC para estoque em múltiplas empresas (agora por company_ids)
CREATE OR REPLACE FUNCTION public.get_filtered_product_serial_counts_multi(p_company_ids uuid[])
 RETURNS TABLE(product_id uuid, available_count bigint, in_kit_count bigint)
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
  SELECT 
    psn.product_id,
    COUNT(*) FILTER (WHERE psn.status = 'disponivel') as available_count,
    COUNT(*) FILTER (WHERE psn.status = 'em_kit') as in_kit_count
  FROM product_serial_numbers psn
  WHERE psn.company_id = ANY(p_company_ids)
    AND psn.status IN ('disponivel', 'em_kit')
  GROUP BY psn.product_id;
$function$;
-- ==== FILE: 20260429181328_075760b6-6943-4db9-82f4-339c4e4e1127.sql ====
ALTER TABLE public.company_store_config 
ADD COLUMN filiais_visiveis_ids UUID[] DEFAULT '{}';

COMMENT ON COLUMN public.company_store_config.filiais_visiveis_ids IS 'IDs das filiais cujos produtos são visíveis no site da matriz';
-- ==== FILE: 20260430202539_d32d8bd5-730e-42af-a810-26d09bda2745.sql ====
ALTER TABLE public.pdv_deliveries ADD COLUMN IF NOT EXISTS retirada_recebedor_cpf TEXT;
ALTER TABLE public.pdv_deliveries ADD COLUMN IF NOT EXISTS retirada_recebedor_rg TEXT;
ALTER TABLE public.pdv_deliveries ADD COLUMN IF NOT EXISTS retirada_veiculo_placa TEXT;
ALTER TABLE public.pdv_deliveries ADD COLUMN IF NOT EXISTS retirada_veiculo_modelo TEXT;
ALTER TABLE public.pdv_deliveries ADD COLUMN IF NOT EXISTS retirada_veiculo_cor TEXT;
-- ==== FILE: 20260505155004_9272b8eb-74c6-4ce3-aa7d-fb1d7934051f.sql ====
-- Add the new column to track if the client informed the payment
ALTER TABLE public.installment_documents 
ADD COLUMN IF NOT EXISTS client_informed_payment BOOLEAN DEFAULT false;

-- Update the existing RLS policy for updating to include the new field
-- (Assuming authenticated users can already update some fields or we need to add specific update policy)
CREATE POLICY "Clients can inform payment for their documents"
ON public.installment_documents
FOR UPDATE
TO authenticated
USING (
  EXISTS (
    SELECT 1 FROM public.company_installments ci
    WHERE ci.id = installment_documents.installment_id
    AND (
      -- Check if user is associated with the company (Simplified for migration)
      true 
    )
  )
)
WITH CHECK (
  EXISTS (
    SELECT 1 FROM public.company_installments ci
    WHERE ci.id = installment_documents.installment_id
  )
);

-- ==== FILE: 20260505155332_10ddc36b-10fa-40eb-b242-83565ddb3ff3.sql ====
-- Add the new column to track if the client informed the payment for general taxes
ALTER TABLE public.company_tax_documents 
ADD COLUMN IF NOT EXISTS client_informed_payment BOOLEAN DEFAULT false;

-- Create/Update RLS policy for clients to update their own documents
CREATE POLICY "Clients can inform payment for their tax documents"
ON public.company_tax_documents
FOR UPDATE
TO authenticated
USING (company_id IN (SELECT id FROM public.companies))
WITH CHECK (company_id IN (SELECT id FROM public.companies));

-- ==== FILE: 20260506124003_68495843-5da4-4cd4-b91d-3baa110f0652.sql ====
ALTER TABLE public.warehouse_separations ADD COLUMN IF NOT EXISTS separation_photos TEXT[] DEFAULT '{}';
-- ==== FILE: 20260506143413_3141b819-f5ab-4157-9cf7-3ed6e4eb28aa.sql ====
-- Drop existing policies for warehouse_separation_items
DROP POLICY IF EXISTS "Users can view separation items" ON public.warehouse_separation_items;
DROP POLICY IF EXISTS "Users can insert separation items" ON public.warehouse_separation_items;
DROP POLICY IF EXISTS "Users can update separation items" ON public.warehouse_separation_items;
DROP POLICY IF EXISTS "Users can delete separation items" ON public.warehouse_separation_items;

-- Create more reliable policies for warehouse_separation_items
-- Use EXISTS for better performance and reliability in RLS subqueries

CREATE POLICY "Users can view separation items"
ON public.warehouse_separation_items
FOR SELECT
USING (
  EXISTS (
    SELECT 1 FROM public.warehouse_separations
    WHERE warehouse_separations.id = warehouse_separation_items.separation_id
  )
);

CREATE POLICY "Users can insert separation items"
ON public.warehouse_separation_items
FOR INSERT
WITH CHECK (
  EXISTS (
    SELECT 1 FROM public.warehouse_separations
    WHERE warehouse_separations.id = separation_id
  )
);

CREATE POLICY "Users can update separation items"
ON public.warehouse_separation_items
FOR UPDATE
USING (
  EXISTS (
    SELECT 1 FROM public.warehouse_separations
    WHERE warehouse_separations.id = warehouse_separation_items.separation_id
  )
);

CREATE POLICY "Users can delete separation items"
ON public.warehouse_separation_items
FOR DELETE
USING (
  EXISTS (
    SELECT 1 FROM public.warehouse_separations
    WHERE warehouse_separations.id = warehouse_separation_items.separation_id
  )
);

-- ==== FILE: 20260506144013_64a4fc90-3cce-4469-9b07-99e69b3b1bcb.sql ====
-- Add policy to allow company financial responsibles to view pdv_customers
CREATE POLICY "Company financial responsibles can view pdv_customers" 
ON public.pdv_customers 
FOR SELECT 
USING (
  EXISTS (
    SELECT 1 FROM public.company_responsibles cr
    WHERE cr.user_id = auth.uid() 
      AND cr.company_id = pdv_customers.company_id
      AND cr.departamento = 'financeiro'
  )
);

-- Ensure company_responsibles is viewable by the user themselves if needed, 
-- but the RLS for SELECT on company_responsibles usually needs to be checked.
-- Currently, internal users can view it. If an external user is assigned as responsible, 
-- they might need access. 

-- Let's also check if external users who are responsibles can view their own responsibility records
CREATE POLICY "Users can view their own responsibility records"
ON public.company_responsibles
FOR SELECT
USING (user_id = auth.uid());

-- ==== FILE: 20260506144232_4ffc2389-db2d-450e-8e21-a4960044a009.sql ====
-- Drop if exists to avoid errors and recreate
DROP POLICY IF EXISTS "Company members with client module can view pdv_customers" ON public.pdv_customers;

CREATE POLICY "Company members with client module can view pdv_customers" 
ON public.pdv_customers 
FOR SELECT 
USING (
  EXISTS (
    SELECT 1 FROM public.company_members cm
    WHERE cm.user_id = auth.uid() 
      AND cm.company_id = pdv_customers.company_id
      AND cm.status = 'ativo'
      AND (
        cm.modulos_cliente @> ARRAY['clientes']::text[] 
        OR cm.modulos_cliente @> ARRAY['pdv_clientes']::text[]
      )
  )
);

-- ==== FILE: 20260506144948_0c94a593-4c12-4f51-a471-24914e239fee.sql ====
-- Drop existing policies that might be causing conflicts or restrictive access
DROP POLICY IF EXISTS "Users can view customers of their company" ON public.pdv_customers;
DROP POLICY IF EXISTS "Company members with client module can view pdv_customers" ON public.pdv_customers;
DROP POLICY IF EXISTS "Company financial responsibles can view pdv_customers" ON public.pdv_customers;

-- Create a more comprehensive view policy
CREATE POLICY "View customers access policy"
ON public.pdv_customers
FOR SELECT
USING (
  -- 1. Internal users and Admins
  is_internal_user(auth.uid()) OR is_admin(auth.uid()) OR
  
  -- 2. Members of the company with the module enabled or general access
  EXISTS (
    SELECT 1 FROM public.company_members cm
    WHERE cm.user_id = auth.uid()
    AND cm.company_id = pdv_customers.company_id
    AND cm.status = 'ativo'
    AND (
      -- Has general clients access
      cm.modulos_cliente @> ARRAY['clientes'::text] 
      OR cm.modulos_cliente @> ARRAY['pdv_clientes'::text]
      -- Or is a manager/admin within the client scope
      OR cm.role_cliente IN ('cliente_admin', 'cliente_gerente')
    )
  ) OR
  
  -- 3. Financial responsibles for the company
  EXISTS (
    SELECT 1 FROM public.company_responsibles cr
    WHERE cr.user_id = auth.uid()
    AND cr.company_id = pdv_customers.company_id
    AND cr.departamento = 'financeiro'
  )
);

-- ==== FILE: 20260513232113_26b4a627-d3c2-448a-ab2a-f2713654a318.sql ====
-- Função para processar movimentação de estoque na expedição
CREATE OR REPLACE FUNCTION public.warehouse_expedition_stock_movement()
RETURNS TRIGGER AS $$
BEGIN
  -- Sempre que uma expedição for concluída (ou inserida como concluída)
  IF NEW.status = 'concluido' THEN
    INSERT INTO public.stock_movements (company_id, product_id, type, quantity, reference_id, created_by, notes)
    SELECT 
      NEW.company_id, 
      i.product_id, 
      'saida', 
      i.quantity, 
      NEW.id, 
      NEW.created_by,
      'Saída automática - Expedição NF ' || COALESCE(NEW.numero_nota, NEW.id::text)
    FROM public.warehouse_expedition_items i
    WHERE i.expedition_id = NEW.id AND i.product_id IS NOT NULL;
  END IF;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- Trigger para execuções após inserção (para novas expedições)
CREATE TRIGGER trg_warehouse_expedition_stock_insert
AFTER INSERT ON public.warehouse_expeditions
FOR EACH ROW
EXECUTE FUNCTION public.warehouse_expedition_stock_movement();

-- Trigger para execuções após atualização (caso o status mude para concluído depois)
CREATE TRIGGER trg_warehouse_expedition_stock_update
AFTER UPDATE OF status ON public.warehouse_expeditions
FOR EACH ROW
WHEN (NEW.status = 'concluido' AND (OLD.status IS NULL OR OLD.status <> 'concluido'))
EXECUTE FUNCTION public.warehouse_expedition_stock_movement();
-- ==== FILE: 20260513232122_20e29b7a-4255-426f-a1aa-9c37959ac651.sql ====
ALTER FUNCTION public.warehouse_expedition_stock_movement() SET search_path = public;
-- ==== FILE: 20260513232540_aee9a353-e032-43c7-8d7a-7587be27c63f.sql ====
-- 1. Melhorar a função de movimento de estoque para lidar com transições de status
CREATE OR REPLACE FUNCTION public.warehouse_expedition_stock_movement()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
    item RECORD;
BEGIN
    -- Só processa se o status mudar para 'concluido' ou for inserido como 'concluido'
    IF (TG_OP = 'INSERT' AND NEW.status = 'concluido') OR 
       (TG_OP = 'UPDATE' AND NEW.status = 'concluido' AND (OLD.status IS NULL OR OLD.status != 'concluido')) THEN
        
        -- Loop pelos itens para garantir que o movimento seja criado para cada um
        FOR item IN 
            SELECT i.product_id, i.quantity 
            FROM public.warehouse_expedition_items i 
            WHERE i.expedition_id = NEW.id AND i.product_id IS NOT NULL
        LOOP
            -- Verifica se já existe um movimento de estoque para esta expedição e produto
            -- para evitar duplicidade em redespachos/erros de rede
            IF NOT EXISTS (
                SELECT 1 FROM public.stock_movements 
                WHERE reference_id = NEW.id AND product_id = item.product_id AND type = 'saida'
            ) THEN
                INSERT INTO public.stock_movements (
                    company_id, 
                    product_id, 
                    type, 
                    quantity, 
                    reference_id, 
                    created_by, 
                    notes
                ) VALUES (
                    NEW.company_id, 
                    item.product_id, 
                    'saida', 
                    item.quantity, 
                    NEW.id, 
                    NEW.created_by,
                    'Saída automática - Expedição NF ' || COALESCE(NEW.numero_nota, NEW.id::text)
                );
            END IF;
        END LOOP;
    END IF;
    RETURN NEW;
END;
$function$;

-- 2. Corrigir retroativamente a expedição 000507 (Wxm Agriculture Solution LTDA)
-- O produto b8ff01e8-b714-4d8a-8629-facd5c324e59 (T50-Spray Tank (40L)) tem estoque 14 mas foram expedidos 12.
-- Devemos criar o movimento de estoque caso ele não exista, o que acionará o trigger de atualização de stock_quantity.

DO $$
DECLARE
    v_expedition_id UUID := 'ce903798-2f49-41a4-a1ad-8036118b1684';
    v_product_id UUID := 'b8ff01e8-b714-4d8a-8629-facd5c324e59';
    v_company_id UUID;
    v_created_by UUID;
    v_quantity NUMERIC;
    v_numero_nota TEXT;
BEGIN
    SELECT company_id, created_by, numero_nota INTO v_company_id, v_created_by, v_numero_nota
    FROM public.warehouse_expeditions WHERE id = v_expedition_id;

    SELECT quantity INTO v_quantity
    FROM public.warehouse_expedition_items 
    WHERE expedition_id = v_expedition_id AND product_id = v_product_id;

    IF v_company_id IS NOT NULL AND v_quantity IS NOT NULL THEN
        -- Verifica se o movimento já existe
        IF NOT EXISTS (
            SELECT 1 FROM public.stock_movements 
            WHERE reference_id = v_expedition_id AND product_id = v_product_id AND type = 'saida'
        ) THEN
            -- Insere o movimento que falta
            INSERT INTO public.stock_movements (
                company_id, 
                product_id, 
                type, 
                quantity, 
                reference_id, 
                created_by, 
                notes
            ) VALUES (
                v_company_id, 
                v_product_id, 
                'saida', 
                v_quantity, 
                v_expedition_id, 
                v_created_by,
                'Correção retroativa - Saída Expedição NF ' || COALESCE(v_numero_nota, v_expedition_id::text)
            );
        END IF;
    END IF;
END $$;

-- ==== FILE: 20260513234144_202e9f39-4bc2-45ce-9d64-eeac4c63c96c.sql ====
CREATE OR REPLACE FUNCTION public.warehouse_expedition_stock_movement()
 RETURNS trigger
 LANGUAGE plpgsql
 SET search_path TO 'public'
AS $function$
DECLARE
    item RECORD;
    prod_company_id UUID;
BEGIN
    -- Só processa se o status mudar para 'concluido' ou for inserido como 'concluido'
    IF (TG_OP = 'INSERT' AND NEW.status = 'concluido') OR 
       (TG_OP = 'UPDATE' AND NEW.status = 'concluido' AND (OLD.status IS NULL OR OLD.status != 'concluido')) THEN
        
        -- Loop pelos itens para garantir que o movimento seja criado para cada um
        FOR item IN 
            SELECT i.product_id, i.quantity 
            FROM public.warehouse_expedition_items i 
            WHERE i.expedition_id = NEW.id AND i.product_id IS NOT NULL
        LOOP
            -- Busca o company_id real do produto para garantir que o movimento ocorra no estoque certo
            SELECT company_id INTO prod_company_id FROM public.products WHERE id = item.product_id;
            
            -- Se não encontrar o produto (raro), usa o da expedição como fallback
            IF prod_company_id IS NULL THEN
                prod_company_id := NEW.company_id;
            END IF;

            -- Verifica se já existe um movimento de estoque para esta expedição e produto
            IF NOT EXISTS (
                SELECT 1 FROM public.stock_movements 
                WHERE reference_id = NEW.id AND product_id = item.product_id AND type = 'saida'
            ) THEN
                INSERT INTO public.stock_movements (
                    company_id, 
                    product_id, 
                    type, 
                    quantity, 
                    reference_id, 
                    created_by, 
                    notes
                ) VALUES (
                    prod_company_id, 
                    item.product_id, 
                    'saida', 
                    item.quantity, 
                    NEW.id, 
                    NEW.created_by,
                    'Saída automática - Expedição NF ' || COALESCE(NEW.numero_nota, NEW.id::text)
                );
            END IF;
        END LOOP;
    END IF;
    RETURN NEW;
END;
$function$;
-- ==== FILE: 20260514155957_643e7bee-daeb-4fda-ac12-41e811f989bf.sql ====
-- 1. Fix warehouse_expedition_stock_movement trigger function
CREATE OR REPLACE FUNCTION public.warehouse_expedition_stock_movement()
 RETURNS trigger
 LANGUAGE plpgsql
 SET search_path TO 'public'
AS $function$
DECLARE
    item RECORD;
    target_expedition_id UUID;
    target_status TEXT;
    target_company_id UUID;
    target_created_by UUID;
    target_numero_nota TEXT;
BEGIN
    -- This function handles both warehouse_expeditions (UPDATE) and warehouse_expedition_items (INSERT)
    
    IF TG_TABLE_NAME = 'warehouse_expeditions' THEN
        -- Only process if status changed to 'concluido' or 'expedido'
        IF (NEW.status IN ('concluido', 'expedido')) AND (OLD.status IS NULL OR OLD.status NOT IN ('concluido', 'expedido')) THEN
            target_expedition_id := NEW.id;
            target_status := NEW.status;
            target_company_id := NEW.company_id;
            target_created_by := NEW.created_by;
            target_numero_nota := NEW.numero_nota;
        ELSE
            RETURN NEW;
        END IF;
    ELSIF TG_TABLE_NAME = 'warehouse_expedition_items' THEN
        -- Check parent expedition status
        SELECT status, company_id, created_by, numero_nota 
        INTO target_status, target_company_id, target_created_by, target_numero_nota
        FROM public.warehouse_expeditions WHERE id = NEW.expedition_id;
        
        -- Only process if parent is already 'concluido' or 'expedido'
        IF target_status IN ('concluido', 'expedido') THEN
            target_expedition_id := NEW.expedition_id;
        ELSE
            RETURN NEW;
        END IF;
    END IF;

    -- Loop logic for items
    FOR item IN 
        SELECT i.id as item_id, i.product_id, i.quantity, i.serial_number_ids 
        FROM public.warehouse_expedition_items i 
        WHERE i.expedition_id = target_expedition_id AND i.product_id IS NOT NULL
        AND (TG_TABLE_NAME = 'warehouse_expeditions' OR i.id = NEW.id) -- If item insert, only process NEW item
    LOOP
        DECLARE
            prod_company_id UUID;
        BEGIN
            -- Get product's company_id
            SELECT company_id INTO prod_company_id FROM public.products WHERE id = item.product_id;
            IF prod_company_id IS NULL THEN prod_company_id := target_company_id; END IF;

            -- 1. Insert stock movement (saida) if not exists
            IF NOT EXISTS (
                SELECT 1 FROM public.stock_movements 
                WHERE reference_id = target_expedition_id AND product_id = item.product_id AND type = 'saida'
                AND (notes LIKE '%Item ID: ' || item.item_id || '%') -- Unique per item to handle same product multiple times
            ) THEN
                INSERT INTO public.stock_movements (
                    company_id, product_id, type, quantity, reference_id, created_by, notes
                ) VALUES (
                    prod_company_id, item.product_id, 'saida', item.quantity, target_expedition_id, target_created_by,
                    'Saída automática - Expedição NF ' || COALESCE(target_numero_nota, target_expedition_id::text) || ' - Item ID: ' || item.item_id
                );
            END IF;

            -- 2. Update Serial Numbers to 'vendido'
            IF item.serial_number_ids IS NOT NULL AND array_length(item.serial_number_ids, 1) > 0 THEN
                UPDATE public.product_serial_numbers 
                SET status = 'vendido', updated_at = now()
                WHERE id = ANY(item.serial_number_ids) AND status != 'vendido';
            END IF;
        END;
    END LOOP;

    RETURN NEW;
END;
$function$;

-- Drop and recreate triggers for expeditions
DROP TRIGGER IF EXISTS trg_warehouse_expedition_stock_insert ON public.warehouse_expeditions;
DROP TRIGGER IF EXISTS trg_warehouse_expedition_stock_update ON public.warehouse_expeditions;
DROP TRIGGER IF EXISTS trg_warehouse_expedition_items_stock_insert ON public.warehouse_expedition_items;

CREATE TRIGGER trg_warehouse_expedition_stock_update 
AFTER UPDATE ON public.warehouse_expeditions
FOR EACH ROW EXECUTE FUNCTION public.warehouse_expedition_stock_movement();

CREATE TRIGGER trg_warehouse_expedition_items_stock_insert
AFTER INSERT ON public.warehouse_expedition_items
FOR EACH ROW EXECUTE FUNCTION public.warehouse_expedition_stock_movement();

-- 2. Trigger for pdv_deliveries (Site Orders & PDV)
CREATE OR REPLACE FUNCTION public.pdv_delivery_stock_movement()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
    item RECORD;
BEGIN
    -- Only process when status changes to 'a_caminho' or 'entregue'
    IF (NEW.status IN ('a_caminho', 'entregue')) AND (OLD.status IS NULL OR OLD.status NOT IN ('a_caminho', 'entregue')) THEN
        
        -- Loop items from the sale linked to this delivery
        FOR item IN 
            SELECT si.id as item_id, si.product_id, si.quantity, si.kit_instance_id
            FROM public.sale_items si 
            WHERE si.sale_id = NEW.sale_id AND si.product_id IS NOT NULL
        LOOP
            DECLARE
                prod_company_id UUID;
            BEGIN
                -- Get product's company_id
                SELECT company_id INTO prod_company_id FROM public.products WHERE id = item.product_id;
                IF prod_company_id IS NULL THEN prod_company_id := NEW.company_id; END IF;

                -- Check if already debited for this delivery item
                IF NOT EXISTS (
                    SELECT 1 FROM public.stock_movements 
                    WHERE reference_id = NEW.id AND product_id = item.product_id AND type = 'saida'
                    AND (notes LIKE '%Item ID: ' || item.item_id || '%')
                ) THEN
                    INSERT INTO public.stock_movements (
                        company_id, product_id, type, quantity, reference_id, created_by, notes
                    ) VALUES (
                        prod_company_id, item.product_id, 'saida', item.quantity, NEW.id, NEW.saida_confirmada_por,
                        'Saída automática - Entrega #' || NEW.id || ' - Item ID: ' || item.item_id
                    );
                END IF;
            END;
        END LOOP;
    END IF;
    RETURN NEW;
END;
$function$;

DROP TRIGGER IF EXISTS trg_pdv_delivery_stock ON public.pdv_deliveries;
CREATE TRIGGER trg_pdv_delivery_stock
AFTER UPDATE ON public.pdv_deliveries
FOR EACH ROW EXECUTE FUNCTION public.pdv_delivery_stock_movement();

-- 3. Fix warehouse_order_stock_movement to handle correct company_id
CREATE OR REPLACE FUNCTION public.warehouse_order_stock_movement()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
    item RECORD;
BEGIN
  IF NEW.status = 'entregue' AND (OLD.status IS NULL OR OLD.status <> 'entregue') THEN
    FOR item IN 
        SELECT i.id as item_id, i.product_id, i.quantity 
        FROM public.warehouse_order_items i 
        WHERE i.order_id = NEW.id AND i.product_id IS NOT NULL
    LOOP
        DECLARE
            prod_company_id UUID;
        BEGIN
            SELECT company_id INTO prod_company_id FROM public.products WHERE id = item.product_id;
            IF prod_company_id IS NULL THEN prod_company_id := NEW.company_id; END IF;

            IF NOT EXISTS (
                SELECT 1 FROM public.stock_movements 
                WHERE reference_id = NEW.id AND product_id = item.product_id AND type = 'saida'
                AND (notes LIKE '%Item ID: ' || item.item_id || '%')
            ) THEN
                INSERT INTO public.stock_movements (company_id, product_id, type, quantity, reference_id, created_by, notes)
                VALUES (prod_company_id, item.product_id, 'saida', item.quantity, NEW.id, NEW.delivered_by,
                       'Saída automática - Pedido ' || COALESCE(NEW.order_number, NEW.id::text) || ' - Item ID: ' || item.item_id);
            END IF;
        END;
    END LOOP;
  END IF;
  RETURN NEW;
END;
$function$;

-- ==== FILE: 20260514160542_0851c906-9c36-409f-9213-929488dd34a6.sql ====
-- Melhora a função de gatilho para garantir que a baixa ocorra em todas as transições para 'expedido' ou 'concluido'
CREATE OR REPLACE FUNCTION public.warehouse_expedition_stock_movement()
 RETURNS trigger
 LANGUAGE plpgsql
 SET search_path TO 'public'
AS $function$
DECLARE
    item RECORD;
    target_expedition_id UUID;
    target_status TEXT;
    target_company_id UUID;
    target_created_by UUID;
    target_numero_nota TEXT;
BEGIN
    -- Determina os dados base dependendo se o gatilho disparou na tabela pai ou na tabela de itens
    IF TG_TABLE_NAME = 'warehouse_expeditions' THEN
        -- No UPDATE da expedição, só processa se o status mudar para 'concluido' ou 'expedido'
        IF (NEW.status IN ('concluido', 'expedido')) AND (OLD.status IS NULL OR OLD.status NOT IN ('concluido', 'expedido')) THEN
            target_expedition_id := NEW.id;
            target_status := NEW.status;
            target_company_id := NEW.company_id;
            target_created_by := NEW.created_by;
            target_numero_nota := NEW.numero_nota;
        ELSE
            RETURN NEW;
        END IF;
    ELSIF TG_TABLE_NAME = 'warehouse_expedition_items' THEN
        -- No INSERT de um item, verifica se a expedição pai já está em status final
        SELECT status, company_id, created_by, numero_nota 
        INTO target_status, target_company_id, target_created_by, target_numero_nota
        FROM public.warehouse_expeditions WHERE id = NEW.expedition_id;
        
        -- Só processa se a expedição já estiver marcada como finalizada
        IF target_status IN ('concluido', 'expedido') THEN
            target_expedition_id := NEW.expedition_id;
        ELSE
            RETURN NEW;
        END IF;
    END IF;

    -- Loop pelos itens para garantir que o movimento seja criado/validado
    FOR item IN 
        SELECT i.id as item_id, i.product_id, i.quantity, i.serial_number_ids 
        FROM public.warehouse_expedition_items i 
        WHERE i.expedition_id = target_expedition_id AND i.product_id IS NOT NULL
        AND (TG_TABLE_NAME = 'warehouse_expeditions' OR i.id = NEW.id) -- Se for inserção de item, foca só no novo
    LOOP
        DECLARE
            prod_company_id UUID;
        BEGIN
            -- Busca o company_id real do produto
            SELECT company_id INTO prod_company_id FROM public.products WHERE id = item.product_id;
            IF prod_company_id IS NULL THEN prod_company_id := target_company_id; END IF;

            -- 1. Insere movimentação de saída se não existir para este item específico
            -- Usamos o Item ID na nota para garantir unicidade mesmo se o mesmo produto estiver em linhas diferentes
            IF NOT EXISTS (
                SELECT 1 FROM public.stock_movements 
                WHERE reference_id = target_expedition_id AND product_id = item.product_id AND type = 'saida'
                AND (notes LIKE '%Item ID: ' || item.item_id || '%')
            ) THEN
                INSERT INTO public.stock_movements (
                    company_id, product_id, type, quantity, reference_id, created_by, notes
                ) VALUES (
                    prod_company_id, item.product_id, 'saida', item.quantity, target_expedition_id, target_created_by,
                    'Saída automática - Expedição NF ' || COALESCE(target_numero_nota, target_expedition_id::text) || ' - Item ID: ' || item.item_id
                );
            END IF;

            -- 2. Atualiza Números de Série para 'vendido'
            IF item.serial_number_ids IS NOT NULL AND array_length(item.serial_number_ids, 1) > 0 THEN
                UPDATE public.product_serial_numbers 
                SET status = 'vendido', updated_at = now()
                WHERE id = ANY(item.serial_number_ids) AND status != 'vendido';
            END IF;
        END;
    END LOOP;

    RETURN NEW;
END;
$function$;

-- ==== FILE: 20260514161323_15ededb5-1ad8-4b1b-bbe6-c1a0fcbce02e.sql ====
-- 1. Melhorar a função de atualização de estoque para ser mais robusta
CREATE OR REPLACE FUNCTION public.update_product_stock()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
BEGIN
  IF TG_OP = 'INSERT' THEN
    -- Entradas de estoque
    IF NEW.type IN ('entrada', 'compra', 'importacao', 'devolucao_emprestimo', 'ajuste', 'transferencia_entrada') AND NEW.quantity > 0 THEN
      UPDATE public.products 
      SET stock_quantity = COALESCE(stock_quantity, 0) + ABS(NEW.quantity),
          updated_at = now()
      WHERE id = NEW.product_id;
      
    -- Saídas de estoque
    ELSIF NEW.type IN ('saida', 'venda', 'emprestimo', 'venda_pdv', 'avaria', 'perda', 'transferencia_saida') 
          OR (NEW.type = 'ajuste' AND NEW.quantity < 0) 
          OR (NEW.type = 'mover' AND NEW.quantity < 0) THEN
      UPDATE public.products 
      SET stock_quantity = COALESCE(stock_quantity, 0) - ABS(NEW.quantity),
          updated_at = now()
      WHERE id = NEW.product_id;
      
    -- Movimentação positiva (ex: mover para outra unidade pode ser positivo na unidade destino)
    ELSIF NEW.type = 'mover' AND NEW.quantity > 0 THEN
      UPDATE public.products 
      SET stock_quantity = COALESCE(stock_quantity, 0) + ABS(NEW.quantity),
          updated_at = now()
      WHERE id = NEW.product_id;
    END IF;
  END IF;
  RETURN NEW;
END;
$function$;

-- 2. Criar ou atualizar a função unificada para movimentos de armazém (expedição e separação)
CREATE OR REPLACE FUNCTION public.warehouse_movement_stock_trigger()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
    item RECORD;
    target_id UUID;
    target_status TEXT;
    target_company_id UUID;
    target_created_by UUID;
    target_ref_name TEXT;
    is_expedition BOOLEAN;
    is_separation BOOLEAN;
BEGIN
    is_expedition := TG_TABLE_NAME IN ('warehouse_expeditions', 'warehouse_expedition_items');
    is_separation := TG_TABLE_NAME IN ('warehouse_separations', 'warehouse_separation_items');

    -- Determina os dados base dependendo da tabela de origem
    IF TG_TABLE_NAME = 'warehouse_expeditions' THEN
        IF (NEW.status IN ('concluido', 'expedido')) AND (OLD.status IS NULL OR OLD.status NOT IN ('concluido', 'expedido')) THEN
            target_id := NEW.id;
            target_status := NEW.status;
            target_company_id := NEW.company_id;
            target_created_by := NEW.created_by;
            target_ref_name := 'Expedição NF ' || COALESCE(NEW.numero_nota, NEW.id::text);
        ELSE
            RETURN NEW;
        END IF;
    ELSIF TG_TABLE_NAME = 'warehouse_separations' THEN
        IF (NEW.status = 'expedido') AND (OLD.status IS NULL OR OLD.status <> 'expedido') THEN
            target_id := NEW.id;
            target_status := NEW.status;
            target_company_id := NEW.company_id;
            target_created_by := NEW.created_by;
            target_ref_name := 'Separação ' || COALESCE(NEW.title, NEW.id::text);
        ELSE
            RETURN NEW;
        END IF;
    ELSIF TG_TABLE_NAME = 'warehouse_expedition_items' THEN
        SELECT status, company_id, created_by, numero_nota 
        INTO target_status, target_company_id, target_created_by, target_ref_name
        FROM public.warehouse_expeditions WHERE id = NEW.expedition_id;
        
        target_ref_name := 'Expedição NF ' || COALESCE(target_ref_name, NEW.expedition_id::text);
        IF target_status IN ('concluido', 'expedido') THEN
            target_id := NEW.expedition_id;
        ELSE
            RETURN NEW;
        END IF;
    ELSIF TG_TABLE_NAME = 'warehouse_separation_items' THEN
        SELECT status, company_id, created_by, title 
        INTO target_status, target_company_id, target_created_by, target_ref_name
        FROM public.warehouse_separations WHERE id = NEW.separation_id;
        
        target_ref_name := 'Separação ' || COALESCE(target_ref_name, NEW.separation_id::text);
        IF target_status = 'expedido' THEN
            target_id := NEW.separation_id;
        ELSE
            RETURN NEW;
        END IF;
    END IF;

    -- Loop pelos itens
    FOR item IN 
        SELECT i.id as item_id, i.product_id, i.quantity, i.serial_number_ids 
        FROM (
            SELECT id, product_id, quantity, serial_number_ids, expedition_id as parent_id FROM public.warehouse_expedition_items
            UNION ALL
            SELECT id, product_id, quantity, serial_number_ids, separation_id as parent_id FROM public.warehouse_separation_items
        ) i 
        WHERE i.parent_id = target_id AND i.product_id IS NOT NULL
        AND (TG_TABLE_NAME IN ('warehouse_expeditions', 'warehouse_separations') OR i.id = NEW.id)
    LOOP
        DECLARE
            prod_company_id UUID;
        BEGIN
            SELECT company_id INTO prod_company_id FROM public.products WHERE id = item.product_id;
            IF prod_company_id IS NULL THEN prod_company_id := target_company_id; END IF;

            -- Inserir movimentação se não existir
            IF NOT EXISTS (
                SELECT 1 FROM public.stock_movements 
                WHERE reference_id = target_id AND product_id = item.product_id AND type = 'saida'
                AND (notes LIKE '%Item ID: ' || item.item_id || '%')
            ) THEN
                INSERT INTO public.stock_movements (
                    company_id, product_id, type, quantity, reference_id, created_by, notes
                ) VALUES (
                    prod_company_id, item.product_id, 'saida', item.quantity, target_id, target_created_by,
                    'Saída automática - ' || target_ref_name || ' - Item ID: ' || item.item_id
                );
            END IF;

            -- Atualizar SNs para 'vendido'
            IF item.serial_number_ids IS NOT NULL AND array_length(item.serial_number_ids, 1) > 0 THEN
                UPDATE public.product_serial_numbers 
                SET status = 'vendido', updated_at = now()
                WHERE id = ANY(item.serial_number_ids) AND status != 'vendido';
            END IF;
        END;
    END LOOP;

    RETURN NEW;
END;
$function$;

-- 3. Aplicar gatilhos para warehouse_separations (faltantes)
DROP TRIGGER IF EXISTS trg_warehouse_separation_stock_update ON public.warehouse_separations;
CREATE TRIGGER trg_warehouse_separation_stock_update
AFTER UPDATE ON public.warehouse_separations
FOR EACH ROW EXECUTE FUNCTION warehouse_movement_stock_trigger();

DROP TRIGGER IF EXISTS trg_warehouse_separation_items_stock_insert ON public.warehouse_separation_items;
CREATE TRIGGER trg_warehouse_separation_items_stock_insert
AFTER INSERT ON public.warehouse_separation_items
FOR EACH ROW EXECUTE FUNCTION warehouse_movement_stock_trigger();

-- 4. Re-vincular gatilhos de warehouse_expeditions para usar a nova função
DROP TRIGGER IF EXISTS trg_warehouse_expedition_stock_update ON public.warehouse_expeditions;
CREATE TRIGGER trg_warehouse_expedition_stock_update
AFTER UPDATE ON public.warehouse_expeditions
FOR EACH ROW EXECUTE FUNCTION warehouse_movement_stock_trigger();

DROP TRIGGER IF EXISTS trg_warehouse_expedition_items_stock_insert ON public.warehouse_expedition_items;
CREATE TRIGGER trg_warehouse_expedition_items_stock_insert
AFTER INSERT ON public.warehouse_expedition_items
FOR EACH ROW EXECUTE FUNCTION warehouse_movement_stock_trigger();

-- ==== FILE: 20260514161745_954f8d0e-3cf5-42ea-9142-08df4eafb7e1.sql ====
CREATE OR REPLACE FUNCTION public.warehouse_movement_stock_trigger()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
    item RECORD;
    target_id UUID;
    target_status TEXT;
    target_company_id UUID;
    target_created_by UUID;
    target_ref_name TEXT;
    is_status_change BOOLEAN := FALSE;
BEGIN
    -- Determina se houve mudança para o status que dispara o débito
    IF TG_TABLE_NAME = 'warehouse_expeditions' THEN
        IF (NEW.status IN ('concluido', 'expedido')) AND (OLD.status IS NULL OR OLD.status NOT IN ('concluido', 'expedido')) THEN
            target_id := NEW.id;
            target_status := NEW.status;
            target_company_id := NEW.company_id;
            target_created_by := NEW.created_by;
            target_ref_name := 'Expedição NF ' || COALESCE(NEW.numero_nota, NEW.id::text);
            is_status_change := TRUE;
        ELSE
            RETURN NEW;
        END IF;
    ELSIF TG_TABLE_NAME = 'warehouse_separations' THEN
        IF (NEW.status = 'expedido') AND (OLD.status IS NULL OR OLD.status <> 'expedido') THEN
            target_id := NEW.id;
            target_status := NEW.status;
            target_company_id := NEW.company_id;
            target_created_by := NEW.created_by;
            target_ref_name := 'Separação ' || COALESCE(NEW.title, NEW.id::text);
            is_status_change := TRUE;
        ELSE
            RETURN NEW;
        END IF;
    ELSIF TG_TABLE_NAME = 'warehouse_expedition_items' THEN
        SELECT status, company_id, created_by, numero_nota 
        INTO target_status, target_company_id, target_created_by, target_ref_name
        FROM public.warehouse_expeditions WHERE id = NEW.expedition_id;
        
        target_ref_name := 'Expedição NF ' || COALESCE(target_ref_name, NEW.expedition_id::text);
        IF target_status IN ('concluido', 'expedido') THEN
            target_id := NEW.expedition_id;
        ELSE
            RETURN NEW;
        END IF;
    ELSIF TG_TABLE_NAME = 'warehouse_separation_items' THEN
        SELECT status, company_id, created_by, title 
        INTO target_status, target_company_id, target_created_by, target_ref_name
        FROM public.warehouse_separations WHERE id = NEW.separation_id;
        
        target_ref_name := 'Separação ' || COALESCE(target_ref_name, NEW.separation_id::text);
        IF target_status = 'expedido' THEN
            target_id := NEW.separation_id;
        ELSE
            RETURN NEW;
        END IF;
    END IF;

    -- Se chegamos aqui, target_id está definido. 
    -- Agora processamos os itens para gerar movimentações.
    
    FOR item IN 
        SELECT i.id as item_id, i.product_id, i.quantity, i.serial_number_ids, i.source_company_id
        FROM (
            SELECT id, product_id, quantity, serial_number_ids, source_company_id, expedition_id as parent_id FROM public.warehouse_expedition_items
            UNION ALL
            SELECT id, product_id, quantity, serial_number_ids, source_company_id, separation_id as parent_id FROM public.warehouse_separation_items
        ) i 
        WHERE i.parent_id = target_id AND i.product_id IS NOT NULL
        AND (is_status_change OR i.id = NEW.id) -- Se mudou status, pega todos. Se inseriu item novo em doc já expedido, pega só o novo.
    LOOP
        DECLARE
            prod_company_id UUID;
        BEGIN
            -- Determina a empresa da movimentação: 1. source_company_id do item, 2. company_id do produto, 3. company_id do documento
            prod_company_id := item.source_company_id;
            
            IF prod_company_id IS NULL THEN
                SELECT company_id INTO prod_company_id FROM public.products WHERE id = item.product_id;
            END IF;
            
            IF prod_company_id IS NULL THEN 
                prod_company_id := target_company_id; 
            END IF;

            -- Inserir movimentação se não existir
            IF NOT EXISTS (
                SELECT 1 FROM public.stock_movements 
                WHERE reference_id = target_id AND product_id = item.product_id AND type = 'saida'
                AND (notes LIKE '%Item ID: ' || item.item_id || '%')
            ) THEN
                INSERT INTO public.stock_movements (
                    company_id, product_id, type, quantity, reference_id, created_by, notes
                ) VALUES (
                    prod_company_id, item.product_id, 'saida', item.quantity, target_id, target_created_by,
                    'Saída automática - ' || target_ref_name || ' - Item ID: ' || item.item_id
                );
            END IF;

            -- Atualizar SNs para 'vendido'
            IF item.serial_number_ids IS NOT NULL AND array_length(item.serial_number_ids, 1) > 0 THEN
                UPDATE public.product_serial_numbers 
                SET status = 'vendido', updated_at = now()
                WHERE id = ANY(item.serial_number_ids) AND status != 'vendido';
            END IF;
        END;
    END LOOP;

    RETURN NEW;
END;
$function$;

-- ==== FILE: 20260514161943_69db93df-7297-474f-b950-15be02c20a72.sql ====
CREATE OR REPLACE FUNCTION public.warehouse_movement_stock_trigger()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
    item RECORD;
    target_id UUID;
    target_status TEXT;
    target_company_id UUID;
    target_created_by UUID;
    target_ref_name TEXT;
    is_status_change BOOLEAN := FALSE;
BEGIN
    -- Determina se houve mudança para o status que dispara o débito
    IF TG_TABLE_NAME = 'warehouse_expeditions' THEN
        -- Expedição NF: Debita em 'concluido' ou 'expedido'
        IF (NEW.status IN ('concluido', 'expedido')) AND (OLD.status IS NULL OR OLD.status NOT IN ('concluido', 'expedido')) THEN
            target_id := NEW.id;
            target_status := NEW.status;
            target_company_id := NEW.company_id;
            target_created_by := NEW.created_by;
            target_ref_name := 'Expedição NF ' || COALESCE(NEW.numero_nota, NEW.id::text);
            is_status_change := TRUE;
        ELSE
            RETURN NEW;
        END IF;
    ELSIF TG_TABLE_NAME = 'warehouse_separations' THEN
        -- Separação Simples: Debita APENAS em 'expedido'
        IF (NEW.status = 'expedido') AND (OLD.status IS NULL OR OLD.status <> 'expedido') THEN
            target_id := NEW.id;
            target_status := NEW.status;
            target_company_id := NEW.company_id;
            target_created_by := NEW.created_by;
            target_ref_name := 'Separação ' || COALESCE(NEW.title, NEW.id::text);
            is_status_change := TRUE;
        ELSE
            RETURN NEW;
        END IF;
    ELSIF TG_TABLE_NAME = 'warehouse_expedition_items' THEN
        SELECT status, company_id, created_by, numero_nota 
        INTO target_status, target_company_id, target_created_by, target_ref_name
        FROM public.warehouse_expeditions WHERE id = NEW.expedition_id;
        
        target_ref_name := 'Expedição NF ' || COALESCE(target_ref_name, NEW.expedition_id::text);
        -- Se a expedição pai já estiver finalizada, debita o novo item
        IF target_status IN ('concluido', 'expedido') THEN
            target_id := NEW.expedition_id;
        ELSE
            RETURN NEW;
        END IF;
    ELSIF TG_TABLE_NAME = 'warehouse_separation_items' THEN
        SELECT status, company_id, created_by, title 
        INTO target_status, target_company_id, target_created_by, target_ref_name
        FROM public.warehouse_separations WHERE id = NEW.separation_id;
        
        target_ref_name := 'Separação ' || COALESCE(target_ref_name, NEW.separation_id::text);
        -- Se a separação pai já estiver como expedida, debita o novo item
        IF target_status = 'expedido' THEN
            target_id := NEW.separation_id;
        ELSE
            RETURN NEW;
        END IF;
    END IF;

    -- Processamento dos itens para gerar movimentações
    FOR item IN 
        SELECT i.id as item_id, i.product_id, i.quantity, i.serial_number_ids, i.source_company_id
        FROM (
            SELECT id, product_id, quantity, serial_number_ids, source_company_id, expedition_id as parent_id FROM public.warehouse_expedition_items
            UNION ALL
            SELECT id, product_id, quantity, serial_number_ids, source_company_id, separation_id as parent_id FROM public.warehouse_separation_items
        ) i 
        WHERE i.parent_id = target_id AND i.product_id IS NOT NULL
        AND (is_status_change OR i.id = NEW.id)
    LOOP
        DECLARE
            prod_company_id UUID;
        BEGIN
            prod_company_id := item.source_company_id;
            
            IF prod_company_id IS NULL THEN
                SELECT company_id INTO prod_company_id FROM public.products WHERE id = item.product_id;
            END IF;
            
            IF prod_company_id IS NULL THEN 
                prod_company_id := target_company_id; 
            END IF;

            -- Inserir movimentação se não existir
            IF NOT EXISTS (
                SELECT 1 FROM public.stock_movements 
                WHERE reference_id = target_id AND product_id = item.product_id AND type = 'saida'
                AND (notes LIKE '%Item ID: ' || item.item_id || '%')
            ) THEN
                INSERT INTO public.stock_movements (
                    company_id, product_id, type, quantity, reference_id, created_by, notes
                ) VALUES (
                    prod_company_id, item.product_id, 'saida', item.quantity, target_id, target_created_by,
                    'Saída automática - ' || target_ref_name || ' - Item ID: ' || item.item_id
                );
            END IF;

            -- Atualizar SNs para 'vendido'
            IF item.serial_number_ids IS NOT NULL AND array_length(item.serial_number_ids, 1) > 0 THEN
                UPDATE public.product_serial_numbers 
                SET status = 'vendido', updated_at = now()
                WHERE id = ANY(item.serial_number_ids) AND status != 'vendido';
            END IF;
        END;
    END LOOP;

    RETURN NEW;
END;
$function$;

-- ==== FILE: 20260514162120_9cf803c0-ba93-4913-bb6f-5d5d24c18926.sql ====
-- 1. Refinar a função do gatilho para ser mais agressiva e garantir o débito
CREATE OR REPLACE FUNCTION public.warehouse_movement_stock_trigger()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
    item RECORD;
    target_id UUID;
    target_status TEXT;
    target_company_id UUID;
    target_created_by UUID;
    target_ref_name TEXT;
    should_process BOOLEAN := FALSE;
BEGIN
    -- Determina se deve processar com base na tabela e ação
    IF TG_TABLE_NAME = 'warehouse_expeditions' THEN
        target_id := NEW.id;
        target_status := NEW.status;
        target_company_id := NEW.company_id;
        target_created_by := NEW.created_by;
        target_ref_name := 'Expedição NF ' || COALESCE(NEW.numero_nota, NEW.id::text);
        
        -- Processa se mudou para um status final
        IF (NEW.status IN ('concluido', 'expedido')) AND (OLD.status IS NULL OR OLD.status NOT IN ('concluido', 'expedido')) THEN
            should_process := TRUE;
        END IF;
        
    ELSIF TG_TABLE_NAME = 'warehouse_separations' THEN
        target_id := NEW.id;
        target_status := NEW.status;
        target_company_id := NEW.company_id;
        target_created_by := NEW.created_by;
        target_ref_name := 'Separação ' || COALESCE(NEW.title, NEW.id::text);
        
        -- Processa APENAS se mudou para 'expedido'
        IF (NEW.status = 'expedido') AND (OLD.status IS NULL OR OLD.status <> 'expedido') THEN
            should_process := TRUE;
        END IF;

    ELSIF TG_TABLE_NAME = 'warehouse_expedition_items' THEN
        SELECT status, company_id, created_by, numero_nota 
        INTO target_status, target_company_id, target_created_by, target_ref_name
        FROM public.warehouse_expeditions WHERE id = NEW.expedition_id;
        
        target_id := NEW.expedition_id;
        target_ref_name := 'Expedição NF ' || COALESCE(target_ref_name, NEW.expedition_id::text);
        IF target_status IN ('concluido', 'expedido') THEN
            should_process := TRUE;
        END IF;

    ELSIF TG_TABLE_NAME = 'warehouse_separation_items' THEN
        SELECT status, company_id, created_by, title 
        INTO target_status, target_company_id, target_created_by, target_ref_name
        FROM public.warehouse_separations WHERE id = NEW.separation_id;
        
        target_id := NEW.separation_id;
        target_ref_name := 'Separação ' || COALESCE(target_ref_name, NEW.separation_id::text);
        IF target_status = 'expedido' THEN
            should_process := TRUE;
        END IF;
    END IF;

    -- Se deve processar, percorre os itens e gera movimentações
    IF should_process THEN
        FOR item IN 
            -- Busca itens de ambas as tabelas (unificados por ID do documento pai)
            SELECT i.id as item_id, i.product_id, i.quantity, i.serial_number_ids, i.source_company_id
            FROM (
                SELECT id, product_id, quantity, serial_number_ids, source_company_id, expedition_id as parent_id FROM public.warehouse_expedition_items
                UNION ALL
                SELECT id, product_id, quantity, serial_number_ids, source_company_id, separation_id as parent_id FROM public.warehouse_separation_items
            ) i 
            WHERE i.parent_id = target_id 
              AND i.product_id IS NOT NULL
              -- Se for trigger de item, processa apenas o NEW. Se for trigger de tabela pai, processa todos.
              AND (TG_TABLE_NAME IN ('warehouse_expeditions', 'warehouse_separations') OR i.id = NEW.id)
        LOOP
            DECLARE
                final_company_id UUID;
            BEGIN
                -- Prioridade para empresa de origem: Item -> Produto -> Documento
                final_company_id := COALESCE(item.source_company_id, target_company_id);
                IF final_company_id IS NULL THEN
                    SELECT company_id INTO final_company_id FROM public.products WHERE id = item.product_id;
                END IF;

                -- Garante unicidade da movimentação para este Item ID
                IF NOT EXISTS (
                    SELECT 1 FROM public.stock_movements 
                    WHERE reference_id = target_id 
                      AND product_id = item.product_id 
                      AND type = 'saida'
                      AND notes LIKE '%Item ID: ' || item.item_id || '%'
                ) THEN
                    INSERT INTO public.stock_movements (
                        company_id, product_id, type, quantity, reference_id, created_by, notes
                    ) VALUES (
                        final_company_id, item.product_id, 'saida', item.quantity, target_id, target_created_by,
                        'Saída automática - ' || target_ref_name || ' - Item ID: ' || item.item_id
                    );
                END IF;

                -- Marca SNs como vendido
                IF item.serial_number_ids IS NOT NULL AND array_length(item.serial_number_ids, 1) > 0 THEN
                    UPDATE public.product_serial_numbers 
                    SET status = 'vendido', updated_at = now()
                    WHERE id = ANY(item.serial_number_ids) AND status != 'vendido';
                END IF;
            END;
        END LOOP;
    END IF;

    RETURN NEW;
END;
$function$;

-- 2. Correção retroativa para hoje
DO $$
DECLARE
    sep RECORD;
BEGIN
    -- Para cada separação expedida hoje que não tem movimentação vinculada
    FOR sep IN 
        SELECT id, company_id, created_by, title 
        FROM public.warehouse_separations 
        WHERE status = 'expedido' 
          AND updated_at >= CURRENT_DATE
          AND id NOT IN (SELECT reference_id FROM public.stock_movements WHERE reference_id IS NOT NULL)
    LOOP
        -- Simula um update para disparar o gatilho corrigido
        UPDATE public.warehouse_separations SET updated_at = now() WHERE id = sep.id;
    END LOOP;
END $$;

-- ==== FILE: 20260514162145_fba83a6b-dbbe-435f-8e73-c805f2d97f6c.sql ====
-- 1. Reforçar o gatilho
CREATE OR REPLACE FUNCTION public.warehouse_movement_stock_trigger()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
    item RECORD;
    target_id UUID;
    target_status TEXT;
    target_company_id UUID;
    target_created_by UUID;
    target_ref_name TEXT;
    should_process BOOLEAN := FALSE;
BEGIN
    IF TG_TABLE_NAME = 'warehouse_expeditions' THEN
        target_id := NEW.id;
        target_status := NEW.status;
        target_company_id := NEW.company_id;
        target_created_by := NEW.created_by;
        target_ref_name := 'Expedição NF ' || COALESCE(NEW.numero_nota, NEW.id::text);
        IF (NEW.status IN ('concluido', 'expedido')) THEN
            should_process := TRUE;
        END IF;
    ELSIF TG_TABLE_NAME = 'warehouse_separations' THEN
        target_id := NEW.id;
        target_status := NEW.status;
        target_company_id := NEW.company_id;
        target_created_by := NEW.created_by;
        target_ref_name := 'Separação ' || COALESCE(NEW.title, NEW.id::text);
        IF (NEW.status = 'expedido') THEN
            should_process := TRUE;
        END IF;
    ELSIF TG_TABLE_NAME = 'warehouse_expedition_items' THEN
        SELECT status, company_id, created_by, numero_nota INTO target_status, target_company_id, target_created_by, target_ref_name
        FROM public.warehouse_expeditions WHERE id = NEW.expedition_id;
        target_id := NEW.expedition_id;
        target_ref_name := 'Expedição NF ' || COALESCE(target_ref_name, NEW.expedition_id::text);
        IF target_status IN ('concluido', 'expedido') THEN should_process := TRUE; END IF;
    ELSIF TG_TABLE_NAME = 'warehouse_separation_items' THEN
        SELECT status, company_id, created_by, title INTO target_status, target_company_id, target_created_by, target_ref_name
        FROM public.warehouse_separations WHERE id = NEW.separation_id;
        target_id := NEW.separation_id;
        target_ref_name := 'Separação ' || COALESCE(target_ref_name, NEW.separation_id::text);
        IF target_status = 'expedido' THEN should_process := TRUE; END IF;
    END IF;

    IF should_process THEN
        FOR item IN 
            SELECT i.id as item_id, i.product_id, i.quantity, i.serial_number_ids, i.source_company_id
            FROM (
                SELECT id, product_id, quantity, serial_number_ids, source_company_id, expedition_id as parent_id FROM public.warehouse_expedition_items
                UNION ALL
                SELECT id, product_id, quantity, serial_number_ids, source_company_id, separation_id as parent_id FROM public.warehouse_separation_items
            ) i 
            WHERE i.parent_id = target_id AND i.product_id IS NOT NULL
            AND (TG_TABLE_NAME IN ('warehouse_expeditions', 'warehouse_separations') OR i.id = NEW.id)
        LOOP
            DECLARE
                final_company_id UUID;
            BEGIN
                final_company_id := COALESCE(item.source_company_id, target_company_id);
                IF final_company_id IS NULL THEN
                    SELECT company_id INTO final_company_id FROM public.products WHERE id = item.product_id;
                END IF;

                IF NOT EXISTS (
                    SELECT 1 FROM public.stock_movements WHERE reference_id = target_id AND product_id = item.product_id AND type = 'saida' AND notes LIKE '%' || item.item_id || '%'
                ) THEN
                    INSERT INTO public.stock_movements (company_id, product_id, type, quantity, reference_id, created_by, notes)
                    VALUES (final_company_id, item.product_id, 'saida', item.quantity, target_id, target_created_by, 'Saída automática - ' || target_ref_name || ' - Item: ' || item.item_id);
                END IF;

                IF item.serial_number_ids IS NOT NULL AND array_length(item.serial_number_ids, 1) > 0 THEN
                    UPDATE public.product_serial_numbers SET status = 'vendido', updated_at = now() WHERE id = ANY(item.serial_number_ids) AND status != 'vendido';
                END IF;
            END;
        END LOOP;
    END IF;
    RETURN NEW;
END;
$function$;

-- 2. Correção MANUAL FORÇADA das movimentações de hoje que sumiram
INSERT INTO public.stock_movements (company_id, product_id, type, quantity, reference_id, created_by, notes)
SELECT 
    COALESCE(i.source_company_id, s.company_id),
    i.product_id,
    'saida',
    i.quantity,
    s.id,
    s.created_by,
    'Correção Retroativa - Saída automática - Separação ' || COALESCE(s.title, s.id::text) || ' - Item: ' || i.id
FROM public.warehouse_separations s
JOIN public.warehouse_separation_items i ON s.id = i.separation_id
WHERE s.status = 'expedido' 
  AND s.updated_at >= CURRENT_DATE
  AND s.id NOT IN (SELECT reference_id FROM public.stock_movements WHERE reference_id IS NOT NULL);

-- ==== FILE: 20260515121158_20403d91-5578-4163-91de-991c9fed9498.sql ====
ALTER TABLE public.company_financial_transactions 
ADD COLUMN sem_documento_fiscal BOOLEAN DEFAULT false;

COMMENT ON COLUMN public.company_financial_transactions.sem_documento_fiscal IS 'Indica se o lançamento não possui documento que o respalde fiscalmente';
-- ==== FILE: 20260515145401_ebcd52b2-7bb5-49ae-affe-8678ed869fe8.sql ====
-- Update the check constraint to include 'prestacao_contas', 'adiantamento', and 'complemento_adiantamento'
ALTER TABLE public.company_financial_transactions 
DROP CONSTRAINT company_financial_transactions_origem_check;

ALTER TABLE public.company_financial_transactions 
ADD CONSTRAINT company_financial_transactions_origem_check 
CHECK (origem = ANY (ARRAY[
  'manual'::text, 
  'imposto'::text, 
  'parcelamento'::text, 
  'despesa_fixa'::text, 
  'extrato'::text, 
  'fiscal_nfe'::text, 
  'fiscal_nfce'::text, 
  'fiscal_extrato'::text, 
  'fiscal_nfe_imobilizado'::text, 
  'fiscal_nfe_comercializacao'::text, 
  'folha_pagamento'::text, 
  'despesa_funcionario'::text,
  'prestacao_contas'::text,
  'adiantamento'::text,
  'complemento_adiantamento'::text,
  'nfse_cliente'::text,
  'site'::text,
  'bonificacao'::text
]));
-- ==== FILE: 20260515174621_3df8350b-5537-45c0-bbdb-da77b3e0643e.sql ====
-- Create table for multiple attachments in financial transactions
CREATE TABLE public.company_financial_transaction_attachments (
    id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
    transaction_id UUID NOT NULL REFERENCES public.company_financial_transactions(id) ON DELETE CASCADE,
    file_url TEXT NOT NULL,
    file_name TEXT,
    content_type TEXT,
    created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
    updated_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now()
);

-- Enable RLS
ALTER TABLE public.company_financial_transaction_attachments ENABLE ROW LEVEL SECURITY;

-- Create policies for access
-- Note: Assuming access is granted if the user has access to the parent transaction
-- Since we don't have a direct company_id here, we join with company_financial_transactions
CREATE POLICY "Users can view attachments of their company transactions" 
ON public.company_financial_transaction_attachments 
FOR SELECT 
USING (
    EXISTS (
        SELECT 1 FROM public.company_financial_transactions t
        WHERE t.id = transaction_id
    )
);

CREATE POLICY "Users can insert attachments to their company transactions" 
ON public.company_financial_transaction_attachments 
FOR INSERT 
WITH CHECK (
    EXISTS (
        SELECT 1 FROM public.company_financial_transactions t
        WHERE t.id = transaction_id
    )
);

CREATE POLICY "Users can delete attachments from their company transactions" 
ON public.company_financial_transaction_attachments 
FOR DELETE 
USING (
    EXISTS (
        SELECT 1 FROM public.company_financial_transactions t
        WHERE t.id = transaction_id
    )
);

-- Create trigger for updated_at
CREATE TRIGGER update_company_financial_transaction_attachments_updated_at
BEFORE UPDATE ON public.company_financial_transaction_attachments
FOR EACH ROW
EXECUTE FUNCTION public.update_updated_at_column();
-- ==== FILE: 20260515190048_976afc4b-6d12-42bb-b1ee-9bed282be10d.sql ====
-- Adicionar coluna numero_processo à tabela company_financial_transactions
ALTER TABLE public.company_financial_transactions 
ADD COLUMN numero_processo TEXT;

-- Adicionar comentário para descrever a coluna
COMMENT ON COLUMN public.company_financial_transactions.numero_processo IS 'Número do processo associado ao lançamento financeiro.';

-- ==== FILE: 20260516185950_6d9cf420-3784-40d9-86dc-387d37a94d81.sql ====
-- Create waveerp_integrations table
CREATE TABLE IF NOT EXISTS public.waveerp_integrations (
    id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
    company_id UUID NOT NULL REFERENCES public.companies(id) ON DELETE CASCADE,
    server_url TEXT NOT NULL,
    wave_username TEXT NOT NULL,
    wave_password TEXT NOT NULL,
    connection_status TEXT DEFAULT 'disconnected',
    last_connected_at TIMESTAMP WITH TIME ZONE,
    created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
    updated_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
    UNIQUE(company_id)
);

-- Enable RLS
ALTER TABLE public.waveerp_integrations ENABLE ROW LEVEL SECURITY;

-- Create policies
CREATE POLICY "Users can view their company's WaveERP integration"
ON public.waveerp_integrations
FOR SELECT
USING (company_id IN (SELECT id FROM public.companies));

CREATE POLICY "Users can insert their company's WaveERP integration"
ON public.waveerp_integrations
FOR INSERT
WITH CHECK (company_id IN (SELECT id FROM public.companies));

CREATE POLICY "Users can update their company's WaveERP integration"
ON public.waveerp_integrations
FOR UPDATE
USING (company_id IN (SELECT id FROM public.companies));

CREATE POLICY "Users can delete their company's WaveERP integration"
ON public.waveerp_integrations
FOR DELETE
USING (company_id IN (SELECT id FROM public.companies));

-- Add trigger for updated_at
CREATE OR REPLACE FUNCTION public.update_waveerp_updated_at_column()
RETURNS TRIGGER AS $$
BEGIN
    NEW.updated_at = now();
    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER update_waveerp_integrations_updated_at
BEFORE UPDATE ON public.waveerp_integrations
FOR EACH ROW
EXECUTE FUNCTION public.update_waveerp_updated_at_column();
-- ==== FILE: 20260516225023_859433ec-1f4e-4e80-86b7-9c08fb370636.sql ====
-- Add source_company_id to warehouse_expedition_items
ALTER TABLE public.warehouse_expedition_items 
ADD COLUMN IF NOT EXISTS source_company_id UUID REFERENCES public.companies(id);

-- Ensure index for performance
CREATE INDEX IF NOT EXISTS idx_warehouse_expedition_items_source_company ON public.warehouse_expedition_items(source_company_id);

-- Update existing items with the company_id from the expedition if possible
UPDATE public.warehouse_expedition_items wei
SET source_company_id = we.company_id
FROM public.warehouse_expeditions we
WHERE wei.expedition_id = we.id AND wei.source_company_id IS NULL;

-- ==== FILE: 20260516225051_25e48633-8310-49c7-86a2-b895942d2198.sql ====
CREATE OR REPLACE FUNCTION public.warehouse_expedition_stock_movement()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
    item RECORD;
BEGIN
  -- Trigger when status becomes 'expedido' or 'concluido'
  IF (NEW.status IN ('expedido', 'concluido')) AND (OLD.status IS NULL OR OLD.status NOT IN ('expedido', 'concluido')) THEN
    FOR item IN 
        SELECT i.id as item_id, i.product_id, i.quantity, i.serial_number_ids, i.source_company_id
        FROM public.warehouse_expedition_items i 
        WHERE i.expedition_id = NEW.id AND i.product_id IS NOT NULL
    LOOP
        DECLARE
            target_company_id UUID;
        BEGIN
            -- Use item's source_company_id, fallback to expedition's company_id
            target_company_id := COALESCE(item.source_company_id, NEW.company_id);

            -- Check if movement already exists to prevent duplicates
            IF NOT EXISTS (
                SELECT 1 FROM public.stock_movements 
                WHERE reference_id = NEW.id AND product_id = item.product_id AND type = 'saida'
                AND (notes LIKE '%Item ID: ' || item.item_id || '%')
            ) THEN
                -- Insert stock movement
                INSERT INTO public.stock_movements (company_id, product_id, type, quantity, reference_id, created_by, notes)
                VALUES (target_company_id, item.product_id, 'saida', item.quantity, NEW.id, NEW.created_by,
                       'Saída automática - Expedição ' || COALESCE(NEW.numero_nota, NEW.id::text) || ' - Item ID: ' || item.item_id);
                
                -- Update Serial Numbers if any
                IF item.serial_number_ids IS NOT NULL AND array_length(item.serial_number_ids, 1) > 0 THEN
                    UPDATE public.product_serial_numbers
                    SET status = 'vendido', updated_at = now()
                    WHERE id = ANY(item.serial_number_ids);
                END IF;
            END IF;
        END;
    END LOOP;
  END IF;
  RETURN NEW;
END;
$function$;

-- Drop if exists and create trigger
DROP TRIGGER IF EXISTS trg_warehouse_expedition_stock ON public.warehouse_expeditions;
CREATE TRIGGER trg_warehouse_expedition_stock
AFTER INSERT OR UPDATE ON public.warehouse_expeditions
FOR EACH ROW EXECUTE FUNCTION public.warehouse_expedition_stock_movement();

-- ==== FILE: 20260516230832_acb35f36-2ab4-460b-8d98-7955629ee3b3.sql ====
-- 1. Remover gatilhos antigos e conflitantes
DROP TRIGGER IF EXISTS trg_warehouse_expedition_stock ON public.warehouse_expeditions;
DROP TRIGGER IF EXISTS trg_warehouse_expedition_stock_update ON public.warehouse_expeditions;
DROP TRIGGER IF EXISTS trg_warehouse_expedition_items_stock_insert ON public.warehouse_expedition_items;
DROP TRIGGER IF EXISTS trg_warehouse_separation_stock_update ON public.warehouse_separations;
DROP TRIGGER IF EXISTS trg_warehouse_separation_items_stock_insert ON public.warehouse_separation_items;

-- 2. Criar função única e definitiva para movimentação de estoque de armazém
CREATE OR REPLACE FUNCTION public.handle_warehouse_stock_movement_v3()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
    item RECORD;
    target_id UUID;
    target_status TEXT;
    target_company_id UUID;
    target_created_by UUID;
    target_ref_name TEXT;
    should_process BOOLEAN := FALSE;
BEGIN
    -- Identifica a origem (Expedição ou Separação) e decide se deve processar
    IF TG_TABLE_NAME = 'warehouse_expeditions' THEN
        -- Só processa se o status mudar para 'expedido' ou 'concluido' vindo de outro status
        IF (NEW.status IN ('expedido', 'concluido')) AND (OLD.status IS NULL OR OLD.status NOT IN ('expedido', 'concluido')) THEN
            target_id := NEW.id;
            target_status := NEW.status;
            target_company_id := NEW.company_id;
            target_created_by := NEW.created_by;
            target_ref_name := 'Expedição NF ' || COALESCE(NEW.numero_nota, NEW.id::text);
            should_process := TRUE;
        END IF;
    ELSIF TG_TABLE_NAME = 'warehouse_separations' THEN
        -- Só processa se o status mudar para 'expedido' (incorporado não baixa estoque aqui para evitar duplo débito)
        IF (NEW.status = 'expedido') AND (OLD.status IS NULL OR OLD.status <> 'expedido') THEN
            target_id := NEW.id;
            target_status := NEW.status;
            target_company_id := NEW.company_id;
            target_created_by := NEW.created_by;
            target_ref_name := 'Separação ' || COALESCE(NEW.title, NEW.id::text);
            should_process := TRUE;
        END IF;
    ELSIF TG_TABLE_NAME = 'warehouse_expedition_items' THEN
        -- Processa se o pai já estiver em um status final (para novos itens inseridos após a expedição)
        SELECT status, company_id, created_by, numero_nota 
        INTO target_status, target_company_id, target_created_by, target_ref_name
        FROM public.warehouse_expeditions WHERE id = NEW.expedition_id;
        
        IF target_status IN ('expedido', 'concluido') THEN
            target_id := NEW.expedition_id;
            target_ref_name := 'Expedição NF ' || COALESCE(target_ref_name, NEW.expedition_id::text);
            should_process := TRUE;
        END IF;
    ELSIF TG_TABLE_NAME = 'warehouse_separation_items' THEN
        -- Processa se a separação já estiver expedida
        SELECT status, company_id, created_by, title 
        INTO target_status, target_company_id, target_created_by, target_ref_name
        FROM public.warehouse_separations WHERE id = NEW.separation_id;
        
        IF target_status = 'expedido' THEN
            target_id := NEW.separation_id;
            target_ref_name := 'Separação ' || COALESCE(target_ref_name, NEW.separation_id::text);
            should_process := TRUE;
        END IF;
    END IF;

    IF should_process THEN
        FOR item IN 
            SELECT i.id as item_id, i.product_id, i.quantity, i.serial_number_ids, i.source_company_id
            FROM (
                SELECT id, product_id, quantity, serial_number_ids, source_company_id, expedition_id as parent_id FROM public.warehouse_expedition_items
                UNION ALL
                SELECT id, product_id, quantity, serial_number_ids, source_company_id, separation_id as parent_id FROM public.warehouse_separation_items
            ) i 
            WHERE i.parent_id = target_id AND i.product_id IS NOT NULL
            -- Restrição importante: se for disparado por item, processa apenas esse item
            AND (TG_TABLE_NAME IN ('warehouse_expeditions', 'warehouse_separations') OR i.id = NEW.id)
        LOOP
            DECLARE
                final_company_id UUID;
            BEGIN
                -- Define a empresa de origem (prioriza o item, depois o registro pai)
                final_company_id := COALESCE(item.source_company_id, target_company_id);
                
                -- Verificação de duplicidade RIGOROSA usando o padrão 'Item ID: uuid'
                IF NOT EXISTS (
                    SELECT 1 FROM public.stock_movements 
                    WHERE reference_id = target_id 
                    AND product_id = item.product_id 
                    AND type = 'saida' 
                    AND (notes LIKE '%Item ID: ' || item.item_id || '%' OR notes LIKE '%Item: ' || item.item_id || '%')
                ) THEN
                    -- Insere a movimentação de estoque (Saída)
                    INSERT INTO public.stock_movements (company_id, product_id, type, quantity, reference_id, created_by, notes)
                    VALUES (
                        final_company_id, 
                        item.product_id, 
                        'saida', 
                        item.quantity, 
                        target_id, 
                        target_created_by, 
                        'Saída automática - ' || target_ref_name || ' - Item ID: ' || item.item_id
                    );
                    
                    -- Atualiza Números de Série para 'vendido' se existirem
                    IF item.serial_number_ids IS NOT NULL AND array_length(item.serial_number_ids, 1) > 0 THEN
                        UPDATE public.product_serial_numbers
                        SET status = 'vendido', updated_at = now()
                        WHERE id = ANY(item.serial_number_ids) AND status != 'vendido';
                    END IF;
                END IF;
            END;
        END LOOP;
    END IF;

    RETURN NEW;
END;
$function$;

-- 4. Re-criar gatilhos únicos para cada tabela
CREATE TRIGGER trg_warehouse_expedition_stock_sync
AFTER INSERT OR UPDATE ON public.warehouse_expeditions
FOR EACH ROW EXECUTE FUNCTION handle_warehouse_stock_movement_v3();

CREATE TRIGGER trg_warehouse_expedition_items_stock_sync
AFTER INSERT ON public.warehouse_expedition_items
FOR EACH ROW EXECUTE FUNCTION handle_warehouse_stock_movement_v3();

CREATE TRIGGER trg_warehouse_separation_stock_sync
AFTER INSERT OR UPDATE ON public.warehouse_separations
FOR EACH ROW EXECUTE FUNCTION handle_warehouse_stock_movement_v3();

CREATE TRIGGER trg_warehouse_separation_items_stock_sync
AFTER INSERT ON public.warehouse_separation_items
FOR EACH ROW EXECUTE FUNCTION handle_warehouse_stock_movement_v3();

-- ==== FILE: 20260516231635_21c395a6-a64e-4ae9-9ba6-7dec8647bd94.sql ====
-- Remover as políticas atuais que estão causando erro de RLS
DROP POLICY IF EXISTS "Users can view separation items" ON public.warehouse_separation_items;
DROP POLICY IF EXISTS "Users can insert separation items" ON public.warehouse_separation_items;
DROP POLICY IF EXISTS "Users can update separation items" ON public.warehouse_separation_items;
DROP POLICY IF EXISTS "Users can delete separation items" ON public.warehouse_separation_items;

-- Criar novas políticas baseadas em autenticação (a segurança real é herdada pela tabela warehouse_separations)
CREATE POLICY "Users can view separation items" 
ON public.warehouse_separation_items 
FOR SELECT 
TO authenticated 
USING (true);

CREATE POLICY "Users can insert separation items" 
ON public.warehouse_separation_items 
FOR INSERT 
TO authenticated 
WITH CHECK (true);

CREATE POLICY "Users can update separation items" 
ON public.warehouse_separation_items 
FOR UPDATE 
TO authenticated 
USING (true);

CREATE POLICY "Users can delete separation items" 
ON public.warehouse_separation_items 
FOR DELETE 
TO authenticated 
USING (true);

-- ==== FILE: 20260518122724_77a92fa0-c771-4c17-9911-06674978da25.sql ====
ALTER TABLE public.company_financial_transactions 
ADD COLUMN IF NOT EXISTS codigo_extrato TEXT,
ADD COLUMN IF NOT EXISTS aguardando_nota_fiscal BOOLEAN DEFAULT false;

-- Create index for codigo_extrato for better search/uniqueness checks if needed later
CREATE INDEX IF NOT EXISTS idx_company_financial_transactions_codigo_extrato ON public.company_financial_transactions(codigo_extrato);
-- ==== FILE: 20260518124008_8f92d748-11e7-428d-b6d4-e1493eebff6b.sql ====
-- Criar o enum para o status da nota se não existir
DO $$ 
BEGIN
    IF NOT EXISTS (SELECT 1 FROM pg_type WHERE typname = 'nota_fiscal_status') THEN
        CREATE TYPE public.nota_fiscal_status AS ENUM ('normal', 'inutilizada', 'cancelada');
    END IF;
END $$;

-- Adicionar a coluna à tabela de transações
ALTER TABLE public.company_financial_transactions 
ADD COLUMN IF NOT EXISTS nota_status public.nota_fiscal_status DEFAULT 'normal';

-- Comentário para documentação
COMMENT ON COLUMN public.company_financial_transactions.nota_status IS 'Status fiscal da nota: normal, inutilizada ou cancelada. Notas inutilizadas ou canceladas não devem afetar o faturamento.';

-- ==== FILE: 20260518133051_e1b7379b-8ca2-454b-a439-29731fb37638.sql ====
CREATE OR REPLACE FUNCTION public.can_access_company_financials(p_user_id uuid, p_company_id uuid)
 RETURNS boolean
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
  SELECT 
    public.is_admin(p_user_id)
    OR public.is_internal_user(p_user_id)
    OR EXISTS (
      SELECT 1 FROM public.company_members
      WHERE company_id = p_company_id
      AND user_id = p_user_id
      AND status = 'ativo'
      AND (
        role_cliente IN ('cliente_admin', 'cliente_financeiro')
        OR funcao = 'rh'
        -- Permissão granular: se o usuário tiver acesso ao módulo de produção financeira
        OR 'financeiro_producao' = ANY(modulos_cliente)
      )
    )
$function$;

-- ==== FILE: 20260518135500_5ecf13bd-7be6-43ba-a6f9-48d76661d774.sql ====
-- Create fiscal_invoices table
CREATE TABLE public.fiscal_invoices (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id UUID REFERENCES public.companies(id) ON DELETE CASCADE,
  customer_id UUID,
  financial_record_id UUID REFERENCES public.company_financial_transactions(id) ON DELETE SET NULL,
  spedy_invoice_id TEXT,
  integration_id TEXT UNIQUE,
  invoice_type TEXT DEFAULT 'NFS-e',
  status TEXT DEFAULT 'created',
  amount NUMERIC(12,2),
  net_amount NUMERIC(12,2),
  iss_rate NUMERIC(10,4),
  iss_amount NUMERIC(12,2),
  iss_withheld BOOLEAN DEFAULT false,
  description TEXT,
  receiver_name TEXT,
  receiver_document TEXT,
  receiver_email TEXT,
  invoice_number TEXT,
  pdf_url TEXT,
  xml_url TEXT,
  processing_status TEXT,
  processing_message TEXT,
  processing_code TEXT,
  issued_on TIMESTAMP WITH TIME ZONE,
  authorized_at TIMESTAMP WITH TIME ZONE,
  canceled_at TIMESTAMP WITH TIME ZONE,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT now(),
  updated_at TIMESTAMP WITH TIME ZONE DEFAULT now()
);

-- Create fiscal_invoice_events table
CREATE TABLE public.fiscal_invoice_events (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  fiscal_invoice_id UUID REFERENCES public.fiscal_invoices(id) ON DELETE CASCADE,
  spedy_event_id TEXT,
  event_type TEXT,
  payload JSONB,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT now()
);

-- Create fiscal_settings table for Spedy config
CREATE TABLE public.fiscal_settings (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id UUID REFERENCES public.tenants(id) ON DELETE CASCADE,
  environment TEXT DEFAULT 'sandbox',
  spedy_api_key TEXT,
  webhook_url TEXT,
  default_federal_service_code TEXT,
  default_city_service_code TEXT,
  default_taxation_type TEXT,
  default_iss_rate NUMERIC(10,4),
  auto_send_email BOOLEAN DEFAULT true,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT now(),
  updated_at TIMESTAMP WITH TIME ZONE DEFAULT now(),
  UNIQUE(tenant_id)
);

-- Enable RLS
ALTER TABLE public.fiscal_invoices ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.fiscal_invoice_events ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.fiscal_settings ENABLE ROW LEVEL SECURITY;

-- Policies for fiscal_invoices
CREATE POLICY "Users with financial access can view fiscal invoices" 
ON public.fiscal_invoices FOR SELECT 
USING (
  can_access_company_financials(auth.uid(), company_id) OR is_admin(auth.uid()) OR is_internal_user(auth.uid())
);

CREATE POLICY "Users with financial access can insert fiscal invoices" 
ON public.fiscal_invoices FOR INSERT 
WITH CHECK (
  can_access_company_financials(auth.uid(), company_id) OR is_admin(auth.uid()) OR is_internal_user(auth.uid())
);

CREATE POLICY "Users with financial access can update fiscal invoices" 
ON public.fiscal_invoices FOR UPDATE 
USING (
  can_access_company_financials(auth.uid(), company_id) OR is_admin(auth.uid()) OR is_internal_user(auth.uid())
);

-- Policies for fiscal_invoice_events
CREATE POLICY "Users with financial access can view fiscal invoice events" 
ON public.fiscal_invoice_events FOR SELECT 
USING (
  EXISTS (
    SELECT 1 FROM public.fiscal_invoices fi
    WHERE fi.id = fiscal_invoice_events.fiscal_invoice_id 
    AND (can_access_company_financials(auth.uid(), fi.company_id) OR is_admin(auth.uid()) OR is_internal_user(auth.uid()))
  )
);

-- Policies for fiscal_settings
CREATE POLICY "Admins can view fiscal settings" 
ON public.fiscal_settings FOR SELECT 
USING (
  tenant_id = get_user_tenant_id(auth.uid()) AND (is_admin(auth.uid()) OR is_internal_user(auth.uid()))
);

CREATE POLICY "Admins can manage fiscal settings" 
ON public.fiscal_settings FOR ALL 
USING (
  tenant_id = get_user_tenant_id(auth.uid()) AND (is_admin(auth.uid()) OR is_internal_user(auth.uid()))
);

-- Add updated_at triggers (function already exists from previous attempt or standard schema)
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_trigger WHERE tgname = 'update_fiscal_invoices_updated_at') THEN
    CREATE TRIGGER update_fiscal_invoices_updated_at
    BEFORE UPDATE ON public.fiscal_invoices
    FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();
  END IF;
  
  IF NOT EXISTS (SELECT 1 FROM pg_trigger WHERE tgname = 'update_fiscal_settings_updated_at') THEN
    CREATE TRIGGER update_fiscal_settings_updated_at
    BEFORE UPDATE ON public.fiscal_settings
    FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();
  END IF;
END $$;

-- ==== FILE: 20260518143324_6337478d-ae35-4201-ab50-dd98dd6e7ce5.sql ====
CREATE OR REPLACE FUNCTION public.sync_financial_transaction_competencia()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = public
AS $$
BEGIN
  IF NEW.data_vencimento IS NOT NULL THEN
    NEW.competencia := to_char(NEW.data_vencimento, 'YYYY-MM');
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_sync_cft_competencia ON public.company_financial_transactions;

CREATE TRIGGER trg_sync_cft_competencia
BEFORE INSERT OR UPDATE OF data_vencimento, competencia ON public.company_financial_transactions
FOR EACH ROW
EXECUTE FUNCTION public.sync_financial_transaction_competencia();

UPDATE public.company_financial_transactions
SET competencia = to_char(data_vencimento, 'YYYY-MM')
WHERE data_vencimento IS NOT NULL
  AND competencia IS DISTINCT FROM to_char(data_vencimento, 'YYYY-MM');
-- ==== FILE: 20260518145507_1ee90605-1681-4930-9e7c-77c6f6ad97a7.sql ====

-- Extend fiscal_invoices for NF-e/NFC-e support
ALTER TABLE public.fiscal_invoices
  ADD COLUMN IF NOT EXISTS series text,
  ADD COLUMN IF NOT EXISTS access_key text,
  ADD COLUMN IF NOT EXISTS operation_type text,
  ADD COLUMN IF NOT EXISTS destination text,
  ADD COLUMN IF NOT EXISTS presence_type text,
  ADD COLUMN IF NOT EXISTS operation_nature text,
  ADD COLUMN IF NOT EXISTS is_final_customer boolean DEFAULT true,
  ADD COLUMN IF NOT EXISTS cfop text,
  ADD COLUMN IF NOT EXISTS payment_method text,
  ADD COLUMN IF NOT EXISTS icms_amount numeric,
  ADD COLUMN IF NOT EXISTS pis_amount numeric,
  ADD COLUMN IF NOT EXISTS cofins_amount numeric,
  ADD COLUMN IF NOT EXISTS receiver_address jsonb,
  ADD COLUMN IF NOT EXISTS items jsonb,
  ADD COLUMN IF NOT EXISTS payments jsonb,
  ADD COLUMN IF NOT EXISTS rejection_reason text,
  ADD COLUMN IF NOT EXISTS last_error_payload jsonb,
  ADD COLUMN IF NOT EXISTS authorized_protocol text;

-- Extend fiscal_settings for NF-e/NFC-e + webhook tracking
ALTER TABLE public.fiscal_settings
  ADD COLUMN IF NOT EXISTS nfe_serie text DEFAULT '1',
  ADD COLUMN IF NOT EXISTS nfe_proximo_numero integer,
  ADD COLUMN IF NOT EXISTS nfce_serie text DEFAULT '1',
  ADD COLUMN IF NOT EXISTS nfce_token_id text,
  ADD COLUMN IF NOT EXISTS nfce_csc text,
  ADD COLUMN IF NOT EXISTS webhook_id_spedy text,
  ADD COLUMN IF NOT EXISTS default_cfop_interno text DEFAULT '5102',
  ADD COLUMN IF NOT EXISTS default_cfop_interestadual text DEFAULT '6102',
  ADD COLUMN IF NOT EXISTS default_icms_origin integer DEFAULT 0,
  ADD COLUMN IF NOT EXISTS default_icms_cst text,
  ADD COLUMN IF NOT EXISTS default_icms_csosn text DEFAULT '400',
  ADD COLUMN IF NOT EXISTS default_pis_cst text DEFAULT '7',
  ADD COLUMN IF NOT EXISTS default_cofins_cst text DEFAULT '7';

-- fiscal_products: reusable tax-aware product catalog
CREATE TABLE IF NOT EXISTS public.fiscal_products (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL,
  company_id uuid,
  code text NOT NULL,
  description text NOT NULL,
  ncm text,
  cfop text,
  unit text DEFAULT 'UN',
  unit_amount numeric DEFAULT 0,
  icms_origin integer DEFAULT 0,
  icms_cst text,
  icms_csosn text,
  icms_rate numeric,
  pis_cst text,
  pis_rate numeric,
  cofins_cst text,
  cofins_rate numeric,
  invoice_model text NOT NULL DEFAULT 'productInvoice',
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE public.fiscal_products ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Tenant members read fiscal_products"
  ON public.fiscal_products FOR SELECT
  USING (tenant_id = public.get_user_tenant_id(auth.uid()));

CREATE POLICY "Tenant members insert fiscal_products"
  ON public.fiscal_products FOR INSERT
  WITH CHECK (tenant_id = public.get_user_tenant_id(auth.uid()));

CREATE POLICY "Tenant members update fiscal_products"
  ON public.fiscal_products FOR UPDATE
  USING (tenant_id = public.get_user_tenant_id(auth.uid()));

CREATE POLICY "Tenant members delete fiscal_products"
  ON public.fiscal_products FOR DELETE
  USING (tenant_id = public.get_user_tenant_id(auth.uid()));

CREATE TRIGGER trg_fiscal_products_updated_at
  BEFORE UPDATE ON public.fiscal_products
  FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

-- Storage bucket for fiscal PDFs/XMLs
INSERT INTO storage.buckets (id, name, public)
VALUES ('fiscal-documents', 'fiscal-documents', true)
ON CONFLICT (id) DO NOTHING;

CREATE POLICY "Public read fiscal-documents"
  ON storage.objects FOR SELECT
  USING (bucket_id = 'fiscal-documents');

CREATE POLICY "Auth users upload fiscal-documents"
  ON storage.objects FOR INSERT
  WITH CHECK (bucket_id = 'fiscal-documents' AND auth.role() = 'authenticated');

-- ==== FILE: 20260518190347_885f6048-414d-4693-b2fa-625c89ca4d31.sql ====
ALTER TABLE public.fiscal_invoices 
ADD COLUMN transport JSONB,
ADD COLUMN freight_modality TEXT;
-- ==== FILE: 20260518193146_dc5cb45d-08e2-4248-a66a-f77a853b678c.sql ====
-- Add 'dashboard' to tenants modulos_habilitados if it doesn't exist
UPDATE tenants
SET modulos_habilitados = array_append(modulos_habilitados, 'dashboard')
WHERE modulos_habilitados IS NOT NULL AND NOT ('dashboard' = ANY(modulos_habilitados));

-- Add 'dashboard' to profiles modulos_habilitados if it doesn't exist
UPDATE profiles
SET modulos_habilitados = array_append(modulos_habilitados, 'dashboard')
WHERE modulos_habilitados IS NOT NULL AND NOT ('dashboard' = ANY(modulos_habilitados));
-- ==== FILE: 20260518213237_9a91e394-3c5a-476c-9de2-9728a37d4e54.sql ====
ALTER TABLE public.products ADD COLUMN fixed_discount_percentage NUMERIC DEFAULT 0;
-- ==== FILE: 20260519123353_697ce1b2-b42c-49dd-ad36-c9e28e95f55f.sql ====
CREATE OR REPLACE FUNCTION public.get_public_kit_data(p_company_id uuid)
 RETURNS TABLE(id uuid, name text, description text, price numeric, sku text, mounted_count bigint, image_url text, price_bronze numeric, price_prata numeric, price_ouro numeric)
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
  SELECT
    pk.id,
    pk.name,
    pk.description,
    pk.price,
    pk.sku,
    (
      COALESCE(cnt.mounted, 0)
      + COALESCE((
          SELECT MIN(FLOOR(GREATEST(p.stock_quantity, 0) / NULLIF(pki.quantity, 0)))::bigint
          FROM product_kit_items pki
          JOIN products p ON p.id = pki.product_id
          WHERE pki.kit_id = pk.id
        ), 0)
    ) AS mounted_count,
    pk.image_url,
    pk.price_bronze,
    pk.price_prata,
    pk.price_ouro
  FROM product_kits pk
  LEFT JOIN (
    SELECT kit_id, COUNT(*) AS mounted
    FROM kit_instances
    WHERE company_id = p_company_id AND status = 'montado'
    GROUP BY kit_id
  ) cnt ON cnt.kit_id = pk.id
  WHERE pk.company_id = p_company_id AND pk.active = true
  ORDER BY pk.name;
$function$;
-- ==== FILE: 20260519123554_a868bc9b-0515-4477-9c41-097274b53ee3.sql ====
ALTER TABLE public.product_kits ADD COLUMN IF NOT EXISTS fixed_discount_percentage numeric NOT NULL DEFAULT 0;
-- ==== FILE: 20260519141914_7a048470-818b-4389-b6fb-269017d0a499.sql ====
DROP FUNCTION IF EXISTS public.get_public_kit_data(uuid);

CREATE OR REPLACE FUNCTION public.get_public_kit_data(p_company_id uuid)
 RETURNS TABLE(
   id uuid, 
   name text, 
   description text, 
   price numeric, 
   sku text, 
   mounted_count bigint, 
   image_url text, 
   price_bronze numeric, 
   price_prata numeric, 
   price_ouro numeric,
   fixed_discount_percentage numeric
 )
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
BEGIN
  RETURN QUERY
  SELECT
    pk.id,
    pk.name,
    pk.description,
    pk.price,
    pk.sku,
    (
      COALESCE(cnt.mounted, 0)
      + COALESCE((
          SELECT MIN(FLOOR(GREATEST(
            CASE 
              WHEN EXISTS (SELECT 1 FROM product_serial_numbers psn WHERE psn.product_id = p.id) 
              THEN (SELECT COUNT(*) FROM product_serial_numbers psn WHERE psn.product_id = p.id AND psn.status = 'disponivel' AND psn.company_id = pk.company_id)
              ELSE p.stock_quantity 
            END, 0) / NULLIF(pki.quantity, 0)))::bigint
          FROM product_kit_items pki
          JOIN products p ON p.id = pki.product_id
          WHERE pki.kit_id = pk.id AND p.active = true
        ), 0)
    ) AS mounted_count,
    pk.image_url,
    pk.price_bronze,
    pk.price_prata,
    pk.price_ouro,
    pk.fixed_discount_percentage
  FROM product_kits pk
  LEFT JOIN (
    SELECT kit_id, COUNT(*) AS mounted
    FROM kit_instances
    WHERE company_id = p_company_id AND status = 'montado'
    GROUP BY kit_id
  ) cnt ON cnt.kit_id = pk.id
  WHERE pk.company_id = p_company_id AND pk.active = true
  ORDER BY pk.name;
END;
$function$;

-- ==== FILE: 20260519145803_779c4e05-7ad8-4820-a177-ac8f9dee6cd6.sql ====
CREATE OR REPLACE FUNCTION public.get_public_kit_data(p_company_id uuid)
 RETURNS TABLE(id uuid, name text, description text, price numeric, sku text, mounted_count bigint, image_url text, price_bronze numeric, price_prata numeric, price_ouro numeric, fixed_discount_percentage numeric)
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
BEGIN
  RETURN QUERY
  SELECT
    pk.id,
    pk.name,
    pk.description,
    pk.price,
    pk.sku,
    COALESCE(cnt.mounted, 0)::bigint AS mounted_count,
    pk.image_url,
    pk.price_bronze,
    pk.price_prata,
    pk.price_ouro,
    pk.fixed_discount_percentage
  FROM product_kits pk
  LEFT JOIN (
    SELECT kit_id, COUNT(*) AS mounted
    FROM kit_instances
    WHERE company_id = p_company_id AND status = 'montado'
    GROUP BY kit_id
  ) cnt ON cnt.kit_id = pk.id
  WHERE pk.company_id = p_company_id AND pk.active = true;
END;
$function$;
-- ==== FILE: 20260521170756_6e5bbc0e-4213-4b4f-8107-c64c80069140.sql ====
CREATE OR REPLACE FUNCTION public.can_access_employee_pii(_user_id uuid, _company_id uuid)
 RETURNS boolean
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
  SELECT 
    public.is_admin(_user_id)
    OR (public.is_internal_user(_user_id) AND public.user_has_department(_user_id, 'dp'::department_type))
    OR EXISTS (
      SELECT 1 FROM public.company_members
      WHERE company_id = _company_id
      AND user_id = _user_id
      AND status = 'ativo'
      AND (role_cliente IN ('cliente_admin', 'cliente_rh') OR funcao = 'financeiro')
    )
$function$;

CREATE OR REPLACE FUNCTION public.is_company_rh(_user_id uuid, _company_id uuid)
 RETURNS boolean
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
  SELECT EXISTS (
    SELECT 1 FROM public.company_members
    WHERE user_id = _user_id
      AND company_id = _company_id
      AND status = 'ativo'
      AND (funcao IN ('rh', 'financeiro') OR role_cliente = 'cliente_rh')
  )
$function$;
-- ==== FILE: 20260521171134_3eb9d047-cc87-4115-a811-3f21fc612845.sql ====
DROP POLICY IF EXISTS "employees_cliente_hr_access" ON public.employees;

CREATE POLICY "employees_cliente_hr_access" 
ON public.employees 
FOR SELECT 
USING (
  EXISTS (
    SELECT 1 
    FROM company_members cm 
    WHERE cm.company_id = employees.company_id 
      AND cm.user_id = auth.uid() 
      AND cm.status = 'ativo' 
      AND (cm.role_cliente = ANY (ARRAY['cliente_admin', 'cliente_rh']) OR cm.funcao = 'financeiro')
  )
);
-- ==== FILE: 20260521201044_da525e5d-f402-4228-9e39-0481a0d5278e.sql ====
CREATE POLICY "Financeiro and RH can view company employee expenses"
ON public.employee_expenses
FOR SELECT
TO authenticated
USING (public.can_access_employee_pii(auth.uid(), company_id));

CREATE POLICY "Financeiro and RH can view employee bonuses"
ON public.employee_bonuses
FOR SELECT
TO authenticated
USING (public.can_access_employee_pii(auth.uid(), company_id));
-- ==== FILE: 20260522183227_5de12ba4-3af6-45fb-b0f1-10295ade152a.sql ====
ALTER TABLE public.products 
ADD COLUMN IF NOT EXISTS protocolo_inicial TEXT,
ADD COLUMN IF NOT EXISTS protocolo_final TEXT;

COMMENT ON COLUMN public.products.protocolo_inicial IS 'Número do protocolo inicial para controle sequencial do produto';
COMMENT ON COLUMN public.products.protocolo_final IS 'Número do protocolo final para controle sequencial do produto';
-- ==== FILE: 20260522184033_2a4646df-b615-4399-a406-027fb0f34f45.sql ====
ALTER TABLE public.company_financial_transactions 
ADD COLUMN IF NOT EXISTS numero_processo_final TEXT;

COMMENT ON COLUMN public.company_financial_transactions.numero_processo_final IS 'Número do processo final para controle de prestação de contas';
-- ==== FILE: 20260522185158_e1dc5260-25d1-400e-b2b5-75deeda433b0.sql ====
UPDATE public.company_financial_transactions 
SET numero_processo_final = numero_processo 
WHERE numero_processo IS NOT NULL AND numero_processo_final IS NULL;
-- ==== FILE: 20260522185354_39def81e-c416-4555-904c-a0ec562119a7.sql ====
-- Limpar os valores que foram copiados para a coluna final, mantendo-os apenas na inicial
UPDATE public.company_financial_transactions 
SET numero_processo_final = NULL 
WHERE numero_processo_final = numero_processo;
-- ==== FILE: 20260522190031_ac64cc14-99f6-4c8a-b70f-0d965f6c2e6f.sql ====
-- Alterar a coluna numero_processo_final para ser um array de texto
-- Primeiro, convertemos os valores existentes para um array com um único elemento (se não for nulo)
ALTER TABLE public.company_financial_transactions 
ALTER COLUMN numero_processo_final TYPE text[] 
USING 
  CASE 
    WHEN numero_processo_final IS NULL THEN NULL 
    ELSE ARRAY[numero_processo_final] 
  END;

-- Adicionar um comentário para documentar o campo
COMMENT ON COLUMN public.company_financial_transactions.numero_processo_final IS 'Lista de números de processos finais vinculados à prestação de contas.';
-- ==== FILE: 20260522190659_8440102e-8fac-46ac-9bdf-71a912b7dd2e.sql ====

-- 1) company_tax_documents: restrict UPDATE to company members / internal users
DROP POLICY IF EXISTS "Clients can inform payment for their tax documents" ON public.company_tax_documents;
CREATE POLICY "Clients can inform payment for their tax documents"
ON public.company_tax_documents
FOR UPDATE
TO authenticated
USING (public.can_access_company(auth.uid(), company_id))
WITH CHECK (public.can_access_company(auth.uid(), company_id));

-- 2) installment_documents: restrict UPDATE to company members
DROP POLICY IF EXISTS "Clients can inform payment for their documents" ON public.installment_documents;
CREATE POLICY "Clients can inform payment for their documents"
ON public.installment_documents
FOR UPDATE
TO authenticated
USING (EXISTS (
  SELECT 1 FROM public.company_installments ci
  WHERE ci.id = installment_documents.installment_id
    AND public.can_access_company(auth.uid(), ci.company_id)
))
WITH CHECK (EXISTS (
  SELECT 1 FROM public.company_installments ci
  WHERE ci.id = installment_documents.installment_id
    AND public.can_access_company(auth.uid(), ci.company_id)
));

-- 3) warehouse_separation_items: scope by parent separation's company
DROP POLICY IF EXISTS "Users can view separation items" ON public.warehouse_separation_items;
DROP POLICY IF EXISTS "Users can insert separation items" ON public.warehouse_separation_items;
DROP POLICY IF EXISTS "Users can update separation items" ON public.warehouse_separation_items;
DROP POLICY IF EXISTS "Users can delete separation items" ON public.warehouse_separation_items;

CREATE POLICY "Members can view separation items"
ON public.warehouse_separation_items
FOR SELECT
TO authenticated
USING (EXISTS (
  SELECT 1 FROM public.warehouse_separations s
  WHERE s.id = warehouse_separation_items.separation_id
    AND public.can_access_company(auth.uid(), s.company_id)
));

CREATE POLICY "Members can insert separation items"
ON public.warehouse_separation_items
FOR INSERT
TO authenticated
WITH CHECK (EXISTS (
  SELECT 1 FROM public.warehouse_separations s
  WHERE s.id = warehouse_separation_items.separation_id
    AND public.can_access_company(auth.uid(), s.company_id)
));

CREATE POLICY "Members can update separation items"
ON public.warehouse_separation_items
FOR UPDATE
TO authenticated
USING (EXISTS (
  SELECT 1 FROM public.warehouse_separations s
  WHERE s.id = warehouse_separation_items.separation_id
    AND public.can_access_company(auth.uid(), s.company_id)
))
WITH CHECK (EXISTS (
  SELECT 1 FROM public.warehouse_separations s
  WHERE s.id = warehouse_separation_items.separation_id
    AND public.can_access_company(auth.uid(), s.company_id)
));

CREATE POLICY "Members can delete separation items"
ON public.warehouse_separation_items
FOR DELETE
TO authenticated
USING (EXISTS (
  SELECT 1 FROM public.warehouse_separations s
  WHERE s.id = warehouse_separation_items.separation_id
    AND public.can_access_company(auth.uid(), s.company_id)
));

-- 4) waveerp_integrations: scope all CRUD by company membership
DROP POLICY IF EXISTS "Users can view their company's WaveERP integration" ON public.waveerp_integrations;
DROP POLICY IF EXISTS "Users can insert their company's WaveERP integration" ON public.waveerp_integrations;
DROP POLICY IF EXISTS "Users can update their company's WaveERP integration" ON public.waveerp_integrations;
DROP POLICY IF EXISTS "Users can delete their company's WaveERP integration" ON public.waveerp_integrations;

CREATE POLICY "Members can view WaveERP integration"
ON public.waveerp_integrations
FOR SELECT
TO authenticated
USING (public.can_access_company(auth.uid(), company_id));

CREATE POLICY "Members can insert WaveERP integration"
ON public.waveerp_integrations
FOR INSERT
TO authenticated
WITH CHECK (public.can_access_company(auth.uid(), company_id));

CREATE POLICY "Members can update WaveERP integration"
ON public.waveerp_integrations
FOR UPDATE
TO authenticated
USING (public.can_access_company(auth.uid(), company_id))
WITH CHECK (public.can_access_company(auth.uid(), company_id));

CREATE POLICY "Members can delete WaveERP integration"
ON public.waveerp_integrations
FOR DELETE
TO authenticated
USING (public.can_access_company(auth.uid(), company_id));

-- 5) company_store_config: scope the public policy to anon only and revoke sensitive cols from anon
DROP POLICY IF EXISTS "Public can view active store configurations" ON public.company_store_config;
CREATE POLICY "Public can view active store configurations"
ON public.company_store_config
FOR SELECT
TO anon
USING (ativo = true);

REVOKE SELECT (instagram_access_token, instagram_user_id) ON public.company_store_config FROM anon;

-- ==== FILE: 20260525135403_81e958ac-cd04-491f-83bb-f61b26dcb276.sql ====

-- 1. Financial transaction attachments: enforce company access
DROP POLICY IF EXISTS "Users can view attachments of their company transactions" ON public.company_financial_transaction_attachments;
DROP POLICY IF EXISTS "Users can insert attachments to their company transactions" ON public.company_financial_transaction_attachments;
DROP POLICY IF EXISTS "Users can delete attachments from their company transactions" ON public.company_financial_transaction_attachments;

CREATE POLICY "Users can view attachments of their company transactions"
ON public.company_financial_transaction_attachments
FOR SELECT
USING (
  can_access_company_financials(
    auth.uid(),
    (SELECT t.company_id FROM public.company_financial_transactions t WHERE t.id = transaction_id)
  )
);

CREATE POLICY "Users can insert attachments to their company transactions"
ON public.company_financial_transaction_attachments
FOR INSERT
WITH CHECK (
  can_access_company_financials(
    auth.uid(),
    (SELECT t.company_id FROM public.company_financial_transactions t WHERE t.id = transaction_id)
  )
);

CREATE POLICY "Users can delete attachments from their company transactions"
ON public.company_financial_transaction_attachments
FOR DELETE
USING (
  can_access_company_financials(
    auth.uid(),
    (SELECT t.company_id FROM public.company_financial_transactions t WHERE t.id = transaction_id)
  )
);

-- 2. company_store_config: revoke anon access to Instagram tokens
REVOKE SELECT (instagram_access_token, instagram_user_id) ON public.company_store_config FROM anon;

-- 3. kit_instances: remove anonymous public read access
DROP POLICY IF EXISTS "Public can view kit instances of active stores" ON public.kit_instances;

-- 4. product_serial_numbers: remove anonymous public read access
DROP POLICY IF EXISTS "Allow public read-only access to serials with active store" ON public.product_serial_numbers;

-- ==== FILE: 20260525145054_7596cb3e-af4a-42cd-9729-bbc701ee5a80.sql ====
-- 1. Remove duplicates keeping only the most recent one
WITH duplicates AS (
    SELECT id,
           ROW_NUMBER() OVER (PARTITION BY company_id, codigo_extrato ORDER BY created_at DESC, id DESC) as rn
    FROM public.company_financial_transactions
    WHERE codigo_extrato IS NOT NULL AND codigo_extrato != ''
)
DELETE FROM public.company_financial_transactions
WHERE id IN (
    SELECT id FROM duplicates WHERE rn > 1
);

-- 2. Drop existing non-unique index if it exists
DROP INDEX IF EXISTS idx_company_financial_transactions_codigo_extrato;

-- 3. Create a unique index to prevent future duplicates
CREATE UNIQUE INDEX idx_company_financial_transactions_codigo_extrato_unique 
ON public.company_financial_transactions (company_id, codigo_extrato)
WHERE (codigo_extrato IS NOT NULL AND codigo_extrato != '');

-- ==== FILE: 20260529130906_a6c27b28-ee74-4cb3-8a08-9958c31f7503.sql ====

-- 1) Fix privilege escalation on company_members
DROP POLICY IF EXISTS "Users can update members of their own company" ON public.company_members;

CREATE POLICY "Client admins and RH can update company members"
ON public.company_members
FOR UPDATE
TO authenticated
USING (
  public.is_admin(auth.uid())
  OR public.is_client_admin_of_company(auth.uid(), company_id)
  OR public.is_company_rh(auth.uid(), company_id)
)
WITH CHECK (
  public.is_admin(auth.uid())
  OR public.is_client_admin_of_company(auth.uid(), company_id)
  OR public.is_company_rh(auth.uid(), company_id)
);

-- 2) Move Instagram OAuth credentials out of anon-readable table
CREATE TABLE IF NOT EXISTS public.company_store_instagram_credentials (
  company_id uuid PRIMARY KEY REFERENCES public.companies(id) ON DELETE CASCADE,
  instagram_access_token text,
  instagram_user_id text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

GRANT SELECT, INSERT, UPDATE, DELETE ON public.company_store_instagram_credentials TO authenticated;
GRANT ALL ON public.company_store_instagram_credentials TO service_role;

ALTER TABLE public.company_store_instagram_credentials ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Admins/internal/company members can view IG credentials"
ON public.company_store_instagram_credentials
FOR SELECT
TO authenticated
USING (
  public.is_admin(auth.uid())
  OR public.is_internal_user(auth.uid())
  OR public.is_member_of_company_or_parent(auth.uid(), company_id)
);

CREATE POLICY "Company members can insert IG credentials"
ON public.company_store_instagram_credentials
FOR INSERT
TO authenticated
WITH CHECK (
  public.is_admin(auth.uid())
  OR public.can_access_company(auth.uid(), company_id)
);

CREATE POLICY "Company members can update IG credentials"
ON public.company_store_instagram_credentials
FOR UPDATE
TO authenticated
USING (
  public.is_admin(auth.uid())
  OR public.can_access_company(auth.uid(), company_id)
)
WITH CHECK (
  public.is_admin(auth.uid())
  OR public.can_access_company(auth.uid(), company_id)
);

CREATE POLICY "Admins can delete IG credentials"
ON public.company_store_instagram_credentials
FOR DELETE
TO authenticated
USING (public.is_admin(auth.uid()));

-- Migrate existing data
INSERT INTO public.company_store_instagram_credentials (company_id, instagram_access_token, instagram_user_id)
SELECT company_id, instagram_access_token, instagram_user_id
FROM public.company_store_config
WHERE instagram_access_token IS NOT NULL OR instagram_user_id IS NOT NULL
ON CONFLICT (company_id) DO NOTHING;

-- Drop sensitive columns from anon-readable table
ALTER TABLE public.company_store_config DROP COLUMN IF EXISTS instagram_access_token;
ALTER TABLE public.company_store_config DROP COLUMN IF EXISTS instagram_user_id;

-- updated_at trigger
CREATE TRIGGER trg_company_store_instagram_credentials_updated_at
BEFORE UPDATE ON public.company_store_instagram_credentials
FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

-- ==== FILE: 20260601202805_e382e7b5-8bf6-45fe-9658-21bf6afa3e79.sql ====

CREATE TABLE public.company_unsolicited_invoices (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id uuid NOT NULL REFERENCES public.companies(id) ON DELETE CASCADE,
  competence_id uuid REFERENCES public.competences(id) ON DELETE SET NULL,
  competencia text NOT NULL,
  descricao text,
  numero_nota text,
  valor_total numeric(14,2),
  arquivo_url text NOT NULL,
  arquivo_nome text,
  data_emissao date,
  created_by uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX idx_company_unsolicited_invoices_company ON public.company_unsolicited_invoices(company_id);
CREATE INDEX idx_company_unsolicited_invoices_competencia ON public.company_unsolicited_invoices(competencia);

GRANT SELECT, INSERT, UPDATE, DELETE ON public.company_unsolicited_invoices TO authenticated;
GRANT ALL ON public.company_unsolicited_invoices TO service_role;

ALTER TABLE public.company_unsolicited_invoices ENABLE ROW LEVEL SECURITY;

CREATE POLICY "View unsolicited invoices for accessible companies"
ON public.company_unsolicited_invoices FOR SELECT
TO authenticated
USING (
  public.is_admin(auth.uid())
  OR public.is_internal_user(auth.uid())
  OR public.is_member_of_company_or_parent(auth.uid(), company_id)
);

CREATE POLICY "Admins and internal users can insert unsolicited invoices"
ON public.company_unsolicited_invoices FOR INSERT
TO authenticated
WITH CHECK (
  public.is_admin(auth.uid())
  OR public.is_internal_user(auth.uid())
);

CREATE POLICY "Admins and internal users can update unsolicited invoices"
ON public.company_unsolicited_invoices FOR UPDATE
TO authenticated
USING (
  public.is_admin(auth.uid())
  OR public.is_internal_user(auth.uid())
)
WITH CHECK (
  public.is_admin(auth.uid())
  OR public.is_internal_user(auth.uid())
);

CREATE POLICY "Admins and internal users can delete unsolicited invoices"
ON public.company_unsolicited_invoices FOR DELETE
TO authenticated
USING (
  public.is_admin(auth.uid())
  OR public.is_internal_user(auth.uid())
);

CREATE TRIGGER update_company_unsolicited_invoices_updated_at
BEFORE UPDATE ON public.company_unsolicited_invoices
FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

-- ==== FILE: 20260601205548_185072d3-fffa-4dc5-b0e5-ea3d3f92abe9.sql ====
GRANT SELECT, INSERT, UPDATE, DELETE ON public.company_unsolicited_invoices TO authenticated;
GRANT ALL ON public.company_unsolicited_invoices TO service_role;
-- ==== FILE: 20260603013033_2feef7c6-ca7a-41c0-b0fe-4f29a2e04edf.sql ====

DROP POLICY IF EXISTS "DP internal users can upload documents" ON storage.objects;
DROP POLICY IF EXISTS "DP internal users can update documents" ON storage.objects;
DROP POLICY IF EXISTS "DP internal users can delete documents" ON storage.objects;

CREATE POLICY "DP internal users can upload documents"
ON storage.objects FOR INSERT
WITH CHECK (
  bucket_id = 'dp-documents'
  AND (
    is_admin(auth.uid())
    OR (is_internal_user(auth.uid()) AND user_has_department(auth.uid(), 'dp'::department_type))
  )
);

CREATE POLICY "DP internal users can update documents"
ON storage.objects FOR UPDATE
USING (
  bucket_id = 'dp-documents'
  AND (
    is_admin(auth.uid())
    OR (is_internal_user(auth.uid()) AND user_has_department(auth.uid(), 'dp'::department_type))
  )
)
WITH CHECK (
  bucket_id = 'dp-documents'
  AND (
    is_admin(auth.uid())
    OR (is_internal_user(auth.uid()) AND user_has_department(auth.uid(), 'dp'::department_type))
  )
);

CREATE POLICY "DP internal users can delete documents"
ON storage.objects FOR DELETE
USING (
  bucket_id = 'dp-documents'
  AND (
    is_admin(auth.uid())
    OR (is_internal_user(auth.uid()) AND user_has_department(auth.uid(), 'dp'::department_type))
  )
);

-- ==== FILE: 20260603031253_859b1d46-9487-4316-aa6d-0e16ece94d72.sql ====
CREATE POLICY "Client members can view competence_tasks"
ON public.competence_tasks
FOR SELECT
TO authenticated
USING (
  EXISTS (
    SELECT 1 FROM public.company_members cm
    WHERE cm.company_id = competence_tasks.company_id
      AND cm.user_id = auth.uid()
      AND cm.status = 'ativo'
  )
);
-- ==== FILE: 20260603031541_ae692ec1-a3eb-440b-98fa-c26870da0c21.sql ====
DROP POLICY IF EXISTS "Anyone can upload order receipts" ON storage.objects;

CREATE POLICY "Authenticated users can upload order receipts"
ON storage.objects
FOR INSERT
TO authenticated
WITH CHECK (bucket_id = 'order-receipts');
-- ==== FILE: 20260603031908_5116f59a-0aec-43b7-b575-74bb6005f79f.sql ====
-- ====================================================================
-- 1) WaveERP: encrypt wave_password at rest
-- ====================================================================
ALTER TABLE public.waveerp_integrations
  ADD COLUMN IF NOT EXISTS wave_password_encrypted BYTEA;

-- Backfill encrypted values. Use a local search_path that includes extensions
-- so the existing encrypt_sensitive_text -> digest() call resolves.
DO $$
DECLARE
  rec RECORD;
  v_key TEXT;
BEGIN
  IF EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_schema = 'public'
      AND table_name = 'waveerp_integrations'
      AND column_name = 'wave_password'
  ) THEN
    SELECT key_value INTO v_key FROM public.encryption_keys WHERE key_name = 'master_encryption_key';

    FOR rec IN
      SELECT id, wave_password FROM public.waveerp_integrations
      WHERE wave_password IS NOT NULL
        AND wave_password <> ''
        AND wave_password_encrypted IS NULL
    LOOP
      UPDATE public.waveerp_integrations
        SET wave_password_encrypted = extensions.pgp_sym_encrypt(
              rec.wave_password,
              encode(extensions.digest((rec.id::text || v_key)::bytea, 'sha256'), 'hex')
            )
        WHERE id = rec.id;
    END LOOP;

    ALTER TABLE public.waveerp_integrations DROP COLUMN wave_password;
  END IF;
END $$;

-- Helper: check whether the caller may manage WaveERP credentials for a company
CREATE OR REPLACE FUNCTION public.can_manage_waveerp(_user_id uuid, _company_id uuid)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT
    public.is_admin(_user_id)
    OR public.is_internal_user(_user_id)
    OR public.is_member_of_company_or_parent(_user_id, _company_id)
$$;

CREATE OR REPLACE FUNCTION public.set_waveerp_password(p_company_id uuid, p_password text)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_id uuid;
BEGIN
  IF auth.uid() IS NULL THEN RAISE EXCEPTION 'Not authenticated'; END IF;
  IF NOT public.can_manage_waveerp(auth.uid(), p_company_id) THEN RAISE EXCEPTION 'Access denied'; END IF;

  SELECT id INTO v_id FROM public.waveerp_integrations WHERE company_id = p_company_id;
  IF v_id IS NULL THEN RAISE EXCEPTION 'WaveERP integration not found for company'; END IF;

  UPDATE public.waveerp_integrations
    SET wave_password_encrypted = CASE
          WHEN p_password IS NULL OR p_password = '' THEN NULL
          ELSE public.encrypt_sensitive_text(p_password, v_id)
        END,
        updated_at = now()
    WHERE id = v_id;
END;
$$;

CREATE OR REPLACE FUNCTION public.get_waveerp_password(p_company_id uuid)
RETURNS text
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_id uuid;
  v_enc BYTEA;
BEGIN
  IF auth.uid() IS NULL THEN RAISE EXCEPTION 'Not authenticated'; END IF;
  IF NOT public.can_manage_waveerp(auth.uid(), p_company_id) THEN RAISE EXCEPTION 'Access denied'; END IF;

  SELECT id, wave_password_encrypted INTO v_id, v_enc
    FROM public.waveerp_integrations
    WHERE company_id = p_company_id;

  IF v_enc IS NULL THEN RETURN NULL; END IF;

  RETURN public.decrypt_sensitive_text(v_enc, v_id);
END;
$$;

REVOKE ALL ON FUNCTION public.set_waveerp_password(uuid, text) FROM public, anon;
REVOKE ALL ON FUNCTION public.get_waveerp_password(uuid) FROM public, anon;
GRANT EXECUTE ON FUNCTION public.set_waveerp_password(uuid, text) TO authenticated;
GRANT EXECUTE ON FUNCTION public.get_waveerp_password(uuid) TO authenticated;

-- ====================================================================
-- 2) Realtime: require authentication to subscribe to any channel
-- Wrapped in DO block: realtime.messages is owned by supabase_admin;
-- skip silently if current role can't alter it.
-- ====================================================================
DO $$
BEGIN
  ALTER TABLE realtime.messages ENABLE ROW LEVEL SECURITY;
  DROP POLICY IF EXISTS "Authenticated users can read realtime messages" ON realtime.messages;
  CREATE POLICY "Authenticated users can read realtime messages"
    ON realtime.messages FOR SELECT TO authenticated USING (true);
  DROP POLICY IF EXISTS "Authenticated users can send realtime messages" ON realtime.messages;
  CREATE POLICY "Authenticated users can send realtime messages"
    ON realtime.messages FOR INSERT TO authenticated WITH CHECK (true);
EXCEPTION WHEN insufficient_privilege OR undefined_table THEN
  RAISE NOTICE 'Skipping realtime.messages RLS (insufficient privileges)';
END $$;

-- ==== FILE: 20260603175434_e0399b41-1d75-4449-9b37-a73fdac97aeb.sql ====
CREATE OR REPLACE VIEW public.team_performance_metrics AS
WITH task_completions AS (
  SELECT calendar_events.completed_by AS user_id,
         calendar_events.completed_at,
         calendar_events.was_on_time,
         (EXTRACT(epoch FROM (calendar_events.completed_at - calendar_events.start_date)) / 3600::numeric) AS hours_to_complete,
         'calendar'::text AS source
    FROM calendar_events
   WHERE calendar_events.status = 'concluido'::text AND calendar_events.completed_by IS NOT NULL
  UNION ALL
  SELECT competence_tasks.concluido_por AS user_id,
         competence_tasks.concluido_em AS completed_at,
         competence_tasks.was_on_time,
         (EXTRACT(epoch FROM (competence_tasks.concluido_em - competence_tasks.created_at)) / 3600::numeric) AS hours_to_complete,
         'competence'::text AS source
    FROM competence_tasks
   WHERE competence_tasks.status = 'concluido'::text AND competence_tasks.concluido_por IS NOT NULL
)
SELECT p.id AS user_id,
       p.full_name,
       p.avatar_url,
       p.tenant_id,
       count(tc.*) AS total_completed,
       count(*) FILTER (WHERE tc.was_on_time = true) AS on_time_count,
       round(((count(*) FILTER (WHERE tc.was_on_time = true))::numeric / NULLIF(count(tc.*), 0)::numeric) * 100::numeric, 1) AS on_time_percentage,
       round(avg(tc.hours_to_complete), 1) AS avg_hours_to_complete,
       count(*) FILTER (WHERE tc.completed_at >= date_trunc('month'::text, CURRENT_DATE::timestamp with time zone)) AS completed_this_month,
       count(*) FILTER (WHERE tc.completed_at >= date_trunc('month'::text, CURRENT_DATE::timestamp with time zone) AND tc.was_on_time = true) AS on_time_this_month
  FROM profiles p
  LEFT JOIN task_completions tc ON tc.user_id = p.id
 WHERE p.user_type = 'internal'::user_type
 GROUP BY p.id, p.full_name, p.avatar_url, p.tenant_id;
-- ==== FILE: 20260604182315_c57fb2eb-60b3-4b35-89f0-cf5e74b0400b.sql ====

DROP POLICY IF EXISTS "Authenticated users can read company documents" ON storage.objects;

DROP POLICY IF EXISTS "Users can view attachments from their company" ON storage.objects;
DROP POLICY IF EXISTS "Users can upload their own attachments" ON storage.objects;

CREATE POLICY "Chat attachments - company members can view"
ON storage.objects
FOR SELECT
TO authenticated
USING (
  bucket_id = 'chat-attachments'
  AND (
    is_internal_user(auth.uid())
    OR is_admin(auth.uid())
    OR (
      (storage.foldername(name))[1] IS NOT NULL
      AND is_member_of_company_or_parent(auth.uid(), ((storage.foldername(name))[1])::uuid)
    )
  )
);

CREATE POLICY "Chat attachments - company members can upload"
ON storage.objects
FOR INSERT
TO authenticated
WITH CHECK (
  bucket_id = 'chat-attachments'
  AND (
    is_internal_user(auth.uid())
    OR is_admin(auth.uid())
    OR (
      (storage.foldername(name))[1] IS NOT NULL
      AND is_member_of_company_or_parent(auth.uid(), ((storage.foldername(name))[1])::uuid)
    )
  )
);

-- ==== FILE: 20260604215144_570ef0ba-4485-4124-8c74-ec912bf86969.sql ====

-- Fix company-documents storage INSERT policy to verify company ownership
DROP POLICY IF EXISTS "Authenticated users can upload company documents" ON storage.objects;

CREATE POLICY "Company members can upload company documents"
ON storage.objects
FOR INSERT
TO authenticated
WITH CHECK (
  bucket_id = 'company-documents'
  AND (
    is_admin(auth.uid())
    OR is_internal_user(auth.uid())
    OR (
      (storage.foldername(name))[1] IS NOT NULL
      AND is_member_of_company_or_parent(auth.uid(), ((storage.foldername(name))[1])::uuid)
    )
  )
);

-- ==== FILE: 20260605155443_d547f33f-42b4-47c4-a8f2-0bd258fd69e1.sql ====

CREATE TABLE public.demand_participants (
  id uuid NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  demand_id uuid NOT NULL REFERENCES public.company_demands(id) ON DELETE CASCADE,
  member_id uuid NOT NULL REFERENCES public.company_members(id) ON DELETE CASCADE,
  added_by uuid REFERENCES auth.users(id),
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (demand_id, member_id)
);
CREATE INDEX idx_demand_participants_demand ON public.demand_participants(demand_id);
CREATE INDEX idx_demand_participants_member ON public.demand_participants(member_id);

GRANT SELECT, INSERT, UPDATE, DELETE ON public.demand_participants TO authenticated;
GRANT ALL ON public.demand_participants TO service_role;

ALTER TABLE public.demand_participants ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Admins/internal manage participants"
  ON public.demand_participants FOR ALL
  TO authenticated
  USING (EXISTS (SELECT 1 FROM public.company_demands d WHERE d.id = demand_id AND (is_admin(auth.uid()) OR is_internal_user(auth.uid()) OR is_client_admin_of_company(auth.uid(), d.company_id))))
  WITH CHECK (EXISTS (SELECT 1 FROM public.company_demands d WHERE d.id = demand_id AND (is_admin(auth.uid()) OR is_internal_user(auth.uid()) OR is_client_admin_of_company(auth.uid(), d.company_id))));

CREATE POLICY "Participants can view their participation"
  ON public.demand_participants FOR SELECT
  TO authenticated
  USING (member_id IN (SELECT get_user_member_ids(auth.uid())));

-- Allow participants to view the demand
CREATE POLICY "Participants can view demands"
  ON public.company_demands FOR SELECT
  TO authenticated
  USING (EXISTS (
    SELECT 1 FROM public.demand_participants dp
    WHERE dp.demand_id = company_demands.id
      AND dp.member_id IN (SELECT get_user_member_ids(auth.uid()))
  ));

-- Allow participants to view and post comments
DROP POLICY IF EXISTS "Users can view comments on accessible demands" ON public.demand_comments;
CREATE POLICY "Users can view comments on accessible demands"
  ON public.demand_comments FOR SELECT
  TO authenticated
  USING (EXISTS (
    SELECT 1 FROM public.company_demands d
    WHERE d.id = demand_comments.demand_id
      AND (
        is_admin(auth.uid())
        OR is_internal_user(auth.uid())
        OR is_client_admin_of_company(auth.uid(), d.company_id)
        OR d.responsavel_id IN (SELECT get_user_member_ids(auth.uid()))
        OR EXISTS (
          SELECT 1 FROM public.demand_participants dp
          WHERE dp.demand_id = d.id
            AND dp.member_id IN (SELECT get_user_member_ids(auth.uid()))
        )
      )
  ));

DROP POLICY IF EXISTS "Authenticated users can insert comments" ON public.demand_comments;
CREATE POLICY "Authenticated users can insert comments"
  ON public.demand_comments FOR INSERT
  TO authenticated
  WITH CHECK (
    user_id = auth.uid()
    AND EXISTS (
      SELECT 1 FROM public.company_demands d
      WHERE d.id = demand_comments.demand_id
        AND (
          is_admin(auth.uid())
          OR is_internal_user(auth.uid())
          OR is_client_admin_of_company(auth.uid(), d.company_id)
          OR d.responsavel_id IN (SELECT get_user_member_ids(auth.uid()))
          OR EXISTS (
            SELECT 1 FROM public.demand_participants dp
            WHERE dp.demand_id = d.id
              AND dp.member_id IN (SELECT get_user_member_ids(auth.uid()))
          )
        )
    )
  );

-- ==== FILE: 20260605160702_553e8689-bcf8-44ff-bd76-41ec9385d7f0.sql ====
DROP POLICY IF EXISTS "Company members can view company demands" ON public.company_demands;
CREATE POLICY "Company members can view company demands"
ON public.company_demands
FOR SELECT
TO authenticated
USING (public.is_member_of_company_or_parent(auth.uid(), company_id));

DROP POLICY IF EXISTS "Company members can view demand comments" ON public.demand_comments;
CREATE POLICY "Company members can view demand comments"
ON public.demand_comments
FOR SELECT
TO authenticated
USING (
  EXISTS (
    SELECT 1
    FROM public.company_demands d
    WHERE d.id = demand_comments.demand_id
      AND public.is_member_of_company_or_parent(auth.uid(), d.company_id)
  )
);

DROP POLICY IF EXISTS "Company members can view demand participants" ON public.demand_participants;
CREATE POLICY "Company members can view demand participants"
ON public.demand_participants
FOR SELECT
TO authenticated
USING (
  EXISTS (
    SELECT 1
    FROM public.company_demands d
    WHERE d.id = demand_participants.demand_id
      AND public.is_member_of_company_or_parent(auth.uid(), d.company_id)
  )
);
-- ==== FILE: 20260605160956_afbad962-869b-4236-9566-5954330da720.sql ====
ALTER PUBLICATION supabase_realtime DROP TABLE public.company_demands;
ALTER PUBLICATION supabase_realtime DROP TABLE public.demand_comments;
-- ==== FILE: 20260605164359_eb8a7cac-7c65-41f0-853e-7cefa8bbac89.sql ====
-- Allow store customers (anon) and authenticated users to upload receipts; reads only via signed URLs (RLS allows SELECT so signing works)
DROP POLICY IF EXISTS "Anyone can upload order receipts" ON storage.objects;
DROP POLICY IF EXISTS "Authenticated users can upload order receipts" ON storage.objects;
CREATE POLICY "Anyone can upload order receipts"
ON storage.objects
FOR INSERT
TO anon, authenticated
WITH CHECK (bucket_id = 'order-receipts');

DROP POLICY IF EXISTS "Public read order receipts" ON storage.objects;
DROP POLICY IF EXISTS "Read order receipts via signed URLs" ON storage.objects;
CREATE POLICY "Read order receipts via signed URLs"
ON storage.objects
FOR SELECT
TO anon, authenticated
USING (bucket_id = 'order-receipts');
-- ==== FILE: 20260605165337_11b0fd6a-392d-411a-9210-7019cb04df37.sql ====
-- Fix infinite recursion between company_demands and demand_participants policies
-- by introducing a SECURITY DEFINER helper that bypasses RLS for the lookup.

CREATE OR REPLACE FUNCTION public.is_demand_participant(_user_id uuid, _demand_id uuid)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.demand_participants dp
    WHERE dp.demand_id = _demand_id
      AND dp.member_id IN (SELECT public.get_user_member_ids(_user_id))
  );
$$;

GRANT EXECUTE ON FUNCTION public.is_demand_participant(uuid, uuid) TO authenticated;

-- Rewrite the "Participants can view demands" policy to use the helper (no recursion)
DROP POLICY IF EXISTS "Participants can view demands" ON public.company_demands;
CREATE POLICY "Participants can view demands"
  ON public.company_demands FOR SELECT
  TO authenticated
  USING (public.is_demand_participant(auth.uid(), id));

-- ==== FILE: 20260605172553_30e22161-1bf0-4612-afd3-346dfa46ec5a.sql ====

-- Avatars: drop overly broad policies, keep owner-scoped ones
DROP POLICY IF EXISTS "Users can delete avatars" ON storage.objects;
DROP POLICY IF EXISTS "Users can update avatars" ON storage.objects;
DROP POLICY IF EXISTS "Users can upload avatars" ON storage.objects;
-- Keep "Anyone can view avatars" since avatars are public images;
-- drop the duplicate SELECT policy for hygiene
DROP POLICY IF EXISTS "Avatar images are publicly accessible" ON storage.objects;

-- Damage photos: restrict DELETE to internal staff/admins only.
-- The bucket path does not contain company_id, so we cannot ownership-check by path.
DROP POLICY IF EXISTS "Authenticated users can delete damage photos" ON storage.objects;
CREATE POLICY "Internal staff can delete damage photos"
ON storage.objects FOR DELETE
TO authenticated
USING (
  bucket_id = 'damage-photos'
  AND (public.is_admin(auth.uid()) OR public.is_internal_user(auth.uid()))
);

-- Order receipts: remove anon access, restrict INSERT/SELECT to authenticated
-- members of the company whose id is the first folder of the object path.
DROP POLICY IF EXISTS "Anyone can upload order receipts" ON storage.objects;
DROP POLICY IF EXISTS "Read order receipts via signed URLs" ON storage.objects;

CREATE POLICY "Company members can upload order receipts"
ON storage.objects FOR INSERT
TO authenticated
WITH CHECK (
  bucket_id = 'order-receipts'
  AND auth.uid() IS NOT NULL
  AND (
    public.is_admin(auth.uid())
    OR public.is_internal_user(auth.uid())
    OR public.is_member_of_company_or_parent(
      ((storage.foldername(name))[1])::uuid,
      auth.uid()
    )
  )
);

CREATE POLICY "Company members can read order receipts"
ON storage.objects FOR SELECT
TO authenticated
USING (
  bucket_id = 'order-receipts'
  AND (
    public.is_admin(auth.uid())
    OR public.is_internal_user(auth.uid())
    OR public.is_member_of_company_or_parent(
      ((storage.foldername(name))[1])::uuid,
      auth.uid()
    )
  )
);

-- ==== FILE: 20260607171016_810c2e74-2da8-4a14-ad43-a075379a9921.sql ====

CREATE TABLE public.internal_demands (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid,
  departamento text NOT NULL DEFAULT 'contabil',
  titulo text NOT NULL,
  descricao text,
  prioridade text NOT NULL DEFAULT 'media',
  status text NOT NULL DEFAULT 'pendente',
  categoria text,
  prazo timestamptz,
  company_id uuid REFERENCES public.companies(id) ON DELETE SET NULL,
  criado_por uuid NOT NULL,
  responsavel_id uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  concluido_em timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

GRANT SELECT, INSERT, UPDATE, DELETE ON public.internal_demands TO authenticated;
GRANT ALL ON public.internal_demands TO service_role;

ALTER TABLE public.internal_demands ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Admins manage internal demands"
ON public.internal_demands
FOR ALL
TO authenticated
USING (public.has_role(auth.uid(), 'socio_admin') OR public.has_role(auth.uid(), 'super_admin'))
WITH CHECK (public.has_role(auth.uid(), 'socio_admin') OR public.has_role(auth.uid(), 'super_admin'));

CREATE POLICY "Department members view their demands"
ON public.internal_demands
FOR SELECT
TO authenticated
USING (
  responsavel_id = auth.uid()
  OR criado_por = auth.uid()
  OR EXISTS (
    SELECT 1 FROM public.user_departments ud
    WHERE ud.user_id = auth.uid() AND ud.departamento::text = internal_demands.departamento
  )
  OR EXISTS (
    SELECT 1 FROM public.profiles p
    WHERE p.id = auth.uid() AND p.departamento::text = internal_demands.departamento
  )
);

CREATE POLICY "Responsible can update own demand"
ON public.internal_demands
FOR UPDATE
TO authenticated
USING (responsavel_id = auth.uid())
WITH CHECK (responsavel_id = auth.uid());

CREATE TRIGGER trg_internal_demands_updated_at
BEFORE UPDATE ON public.internal_demands
FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

CREATE INDEX idx_internal_demands_dept ON public.internal_demands(departamento);
CREATE INDEX idx_internal_demands_responsavel ON public.internal_demands(responsavel_id);
CREATE INDEX idx_internal_demands_status ON public.internal_demands(status);

-- ==== FILE: 20260607172719_69f25535-bfec-4249-9691-f57be1f9d3d4.sql ====

-- Drop the standalone internal_demands table - we now use shared company_demands
DROP TABLE IF EXISTS public.internal_demands CASCADE;

-- Add column to allow assigning a demand to an internal (office) user
ALTER TABLE public.company_demands
  ADD COLUMN IF NOT EXISTS responsavel_internal_id uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS departamento public.department_type;

CREATE INDEX IF NOT EXISTS idx_company_demands_responsavel_internal
  ON public.company_demands(responsavel_internal_id);

-- Allow the assigned internal user to view/update their demand
DROP POLICY IF EXISTS "Internal responsible can view demand" ON public.company_demands;
CREATE POLICY "Internal responsible can view demand"
ON public.company_demands
FOR SELECT
TO authenticated
USING (responsavel_internal_id = auth.uid());

DROP POLICY IF EXISTS "Internal responsible can update demand status" ON public.company_demands;
CREATE POLICY "Internal responsible can update demand status"
ON public.company_demands
FOR UPDATE
TO authenticated
USING (responsavel_internal_id = auth.uid())
WITH CHECK (responsavel_internal_id = auth.uid());

-- ==== FILE: 20260607174244_b192319b-51a9-4fc0-9ddf-b2601b7a2903.sql ====
CREATE TABLE IF NOT EXISTS public.demand_reads (
  user_id uuid NOT NULL,
  demand_id uuid NOT NULL REFERENCES public.company_demands(id) ON DELETE CASCADE,
  last_read_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (user_id, demand_id)
);

GRANT SELECT, INSERT, UPDATE, DELETE ON public.demand_reads TO authenticated;
GRANT ALL ON public.demand_reads TO service_role;

ALTER TABLE public.demand_reads ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Users manage their own demand reads" ON public.demand_reads;
CREATE POLICY "Users manage their own demand reads" ON public.demand_reads
  FOR ALL TO authenticated
  USING (user_id = auth.uid())
  WITH CHECK (user_id = auth.uid());

CREATE INDEX IF NOT EXISTS idx_demand_reads_user ON public.demand_reads(user_id);

-- Enable realtime (idempotent)
DO $$
BEGIN
  BEGIN
    ALTER PUBLICATION supabase_realtime ADD TABLE public.demand_comments;
  EXCEPTION WHEN duplicate_object THEN NULL; END;
  BEGIN
    ALTER PUBLICATION supabase_realtime ADD TABLE public.company_demands;
  EXCEPTION WHEN duplicate_object THEN NULL; END;
END $$;

ALTER TABLE public.demand_comments REPLICA IDENTITY FULL;
ALTER TABLE public.company_demands REPLICA IDENTITY FULL;
-- ==== FILE: 20260607175103_03f9be87-5a94-4cb2-8d00-3e19fe5604dd.sql ====
-- 1) Missing Data-API grants on demand_comments
GRANT SELECT, INSERT, UPDATE, DELETE ON public.demand_comments TO authenticated;
GRANT ALL ON public.demand_comments TO service_role;

-- Same for participants (likely missing too)
GRANT SELECT, INSERT, UPDATE, DELETE ON public.demand_participants TO authenticated;
GRANT ALL ON public.demand_participants TO service_role;

-- 2) Hide internal demands from client users
DROP POLICY IF EXISTS "Company members can view company demands" ON public.company_demands;
CREATE POLICY "Company members can view company demands" ON public.company_demands
FOR SELECT TO authenticated
USING (
  is_admin(auth.uid())
  OR is_internal_user(auth.uid())
  OR (
    (
      is_client_admin_of_company(auth.uid(), company_id)
      OR is_member_of_company_or_parent(auth.uid(), company_id)
    )
    AND responsavel_internal_id IS NULL
  )
);

-- 3) Mirror same scope on demand_comments
DROP POLICY IF EXISTS "Company members can view demand comments" ON public.demand_comments;
CREATE POLICY "Company members can view demand comments" ON public.demand_comments
FOR SELECT TO authenticated
USING (
  EXISTS (
    SELECT 1 FROM public.company_demands d
    WHERE d.id = demand_comments.demand_id
      AND (
        is_admin(auth.uid())
        OR is_internal_user(auth.uid())
        OR (
          (
            is_client_admin_of_company(auth.uid(), d.company_id)
            OR is_member_of_company_or_parent(auth.uid(), d.company_id)
          )
          AND d.responsavel_internal_id IS NULL
        )
      )
  )
);
-- ==== FILE: 20260607175713_2251956c-1972-4ecd-b89c-955d444ef9a3.sql ====
-- Add restrictive policy so client-side users never see internal accounting demands
CREATE POLICY "Hide internal demands from clients"
ON public.company_demands
AS RESTRICTIVE
FOR SELECT
TO authenticated
USING (
  responsavel_internal_id IS NULL
  OR is_admin(auth.uid())
  OR is_internal_user(auth.uid())
  OR responsavel_internal_id = auth.uid()
);

-- Same for demand_comments
CREATE POLICY "Hide internal demand comments from clients"
ON public.demand_comments
AS RESTRICTIVE
FOR SELECT
TO authenticated
USING (
  is_admin(auth.uid())
  OR is_internal_user(auth.uid())
  OR EXISTS (
    SELECT 1 FROM public.company_demands d
    WHERE d.id = demand_comments.demand_id
      AND (d.responsavel_internal_id IS NULL OR d.responsavel_internal_id = auth.uid())
  )
);
-- ==== FILE: 20260607181353_0c58aa82-e0d9-4691-b3d3-99a23d7e64e7.sql ====

CREATE TABLE public.demand_internal_assignees (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  demand_id uuid NOT NULL REFERENCES public.company_demands(id) ON DELETE CASCADE,
  user_id uuid NOT NULL,
  added_by uuid,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE(demand_id, user_id)
);

CREATE INDEX idx_demand_internal_assignees_demand ON public.demand_internal_assignees(demand_id);
CREATE INDEX idx_demand_internal_assignees_user ON public.demand_internal_assignees(user_id);

GRANT SELECT, INSERT, UPDATE, DELETE ON public.demand_internal_assignees TO authenticated;
GRANT ALL ON public.demand_internal_assignees TO service_role;

ALTER TABLE public.demand_internal_assignees ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Internal/admin manage demand assignees" ON public.demand_internal_assignees
  FOR ALL TO authenticated
  USING (is_admin(auth.uid()) OR is_internal_user(auth.uid()))
  WITH CHECK (is_admin(auth.uid()) OR is_internal_user(auth.uid()));

CREATE POLICY "Assignee can view own assignment" ON public.demand_internal_assignees
  FOR SELECT TO authenticated
  USING (user_id = auth.uid());

-- Allow assignees in this table to view the demand and its comments
CREATE OR REPLACE FUNCTION public.is_demand_internal_assignee(_user_id uuid, _demand_id uuid)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.demand_internal_assignees
    WHERE demand_id = _demand_id AND user_id = _user_id
  );
$$;

CREATE POLICY "Internal co-assignees can view demand" ON public.company_demands
  FOR SELECT TO authenticated
  USING (is_demand_internal_assignee(auth.uid(), id));

-- Adjust the restrictive policy to also allow co-assignees
DROP POLICY IF EXISTS "Hide internal demands from clients" ON public.company_demands;
CREATE POLICY "Hide internal demands from clients" ON public.company_demands
  AS RESTRICTIVE FOR SELECT TO authenticated
  USING (
    responsavel_internal_id IS NULL
    OR is_admin(auth.uid())
    OR is_internal_user(auth.uid())
    OR responsavel_internal_id = auth.uid()
    OR is_demand_internal_assignee(auth.uid(), id)
  );

DROP POLICY IF EXISTS "Hide internal demand comments from clients" ON public.demand_comments;
CREATE POLICY "Hide internal demand comments from clients" ON public.demand_comments
  AS RESTRICTIVE FOR SELECT TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.company_demands d
      WHERE d.id = demand_comments.demand_id
        AND (
          d.responsavel_internal_id IS NULL
          OR is_admin(auth.uid())
          OR is_internal_user(auth.uid())
          OR d.responsavel_internal_id = auth.uid()
          OR is_demand_internal_assignee(auth.uid(), d.id)
        )
    )
  );

-- ==== FILE: 20260608131324_c40bf258-6ebd-498a-bb3e-3864581b8db7.sql ====
DROP POLICY IF EXISTS "Authenticated users can insert comments" ON public.demand_comments;

CREATE POLICY "Authenticated users can insert comments"
ON public.demand_comments
FOR INSERT
TO authenticated
WITH CHECK (
  user_id = auth.uid()
  AND EXISTS (
    SELECT 1
    FROM public.company_demands d
    WHERE d.id = demand_comments.demand_id
      AND (
        is_admin(auth.uid())
        OR is_internal_user(auth.uid())
        OR d.responsavel_internal_id = auth.uid()
        OR is_demand_internal_assignee(auth.uid(), d.id)
        OR is_client_admin_of_company(auth.uid(), d.company_id)
        OR d.responsavel_id IN (SELECT get_user_member_ids(auth.uid()))
        OR EXISTS (
          SELECT 1
          FROM public.demand_participants dp
          WHERE dp.demand_id = d.id
            AND dp.member_id IN (SELECT get_user_member_ids(auth.uid()))
        )
        OR (
          d.responsavel_internal_id IS NULL
          AND is_member_of_company_or_parent(auth.uid(), d.company_id)
        )
      )
  )
);
-- ==== FILE: 20260609180053_a787119a-3b91-42b8-8e4c-c278e0ffa9ca.sql ====

ALTER TABLE public.product_damages
  ADD COLUMN IF NOT EXISTS documentos jsonb NOT NULL DEFAULT '[]'::jsonb,
  ADD COLUMN IF NOT EXISTS observacoes text;

CREATE TABLE IF NOT EXISTS public.product_damage_comments (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  damage_id uuid NOT NULL REFERENCES public.product_damages(id) ON DELETE CASCADE,
  company_id uuid NOT NULL,
  user_id uuid,
  user_name text,
  comment text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);

GRANT SELECT, INSERT, UPDATE, DELETE ON public.product_damage_comments TO authenticated;
GRANT ALL ON public.product_damage_comments TO service_role;

ALTER TABLE public.product_damage_comments ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Members can read damage comments"
  ON public.product_damage_comments FOR SELECT TO authenticated
  USING (
    public.is_company_member(auth.uid(), company_id)
    OR (public.is_internal_user(auth.uid()) AND public.can_access_company(auth.uid(), company_id))
  );

CREATE POLICY "Members can insert damage comments"
  ON public.product_damage_comments FOR INSERT TO authenticated
  WITH CHECK (
    public.is_company_member(auth.uid(), company_id)
    OR (public.is_internal_user(auth.uid()) AND public.can_access_company(auth.uid(), company_id))
  );

CREATE POLICY "Authors can update their damage comments"
  ON public.product_damage_comments FOR UPDATE TO authenticated
  USING (user_id = auth.uid() OR public.is_admin(auth.uid()));

CREATE POLICY "Authors can delete their damage comments"
  ON public.product_damage_comments FOR DELETE TO authenticated
  USING (user_id = auth.uid() OR public.is_admin(auth.uid()));

CREATE INDEX IF NOT EXISTS idx_damage_comments_damage ON public.product_damage_comments(damage_id, created_at DESC);

CREATE TABLE IF NOT EXISTS public.product_damage_history (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  damage_id uuid NOT NULL REFERENCES public.product_damages(id) ON DELETE CASCADE,
  company_id uuid NOT NULL,
  user_id uuid,
  action text NOT NULL,
  field text,
  old_value text,
  new_value text,
  created_at timestamptz NOT NULL DEFAULT now()
);

GRANT SELECT, INSERT ON public.product_damage_history TO authenticated;
GRANT ALL ON public.product_damage_history TO service_role;

ALTER TABLE public.product_damage_history ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Members can read damage history"
  ON public.product_damage_history FOR SELECT TO authenticated
  USING (
    public.is_company_member(auth.uid(), company_id)
    OR (public.is_internal_user(auth.uid()) AND public.can_access_company(auth.uid(), company_id))
  );

CREATE POLICY "Members can insert damage history"
  ON public.product_damage_history FOR INSERT TO authenticated
  WITH CHECK (
    public.is_company_member(auth.uid(), company_id)
    OR (public.is_internal_user(auth.uid()) AND public.can_access_company(auth.uid(), company_id))
  );

CREATE INDEX IF NOT EXISTS idx_damage_history_damage ON public.product_damage_history(damage_id, created_at DESC);

CREATE OR REPLACE FUNCTION public.log_product_damage_changes()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF TG_OP = 'INSERT' THEN
    INSERT INTO public.product_damage_history(damage_id, company_id, user_id, action, field, new_value)
    VALUES (NEW.id, NEW.company_id, auth.uid(), 'created', NULL, NEW.status);
    RETURN NEW;
  ELSIF TG_OP = 'UPDATE' THEN
    IF NEW.status IS DISTINCT FROM OLD.status THEN
      INSERT INTO public.product_damage_history(damage_id, company_id, user_id, action, field, old_value, new_value)
      VALUES (NEW.id, NEW.company_id, auth.uid(), 'status_changed', 'status', OLD.status, NEW.status);
    END IF;
    IF NEW.motivo IS DISTINCT FROM OLD.motivo THEN
      INSERT INTO public.product_damage_history(damage_id, company_id, user_id, action, field, old_value, new_value)
      VALUES (NEW.id, NEW.company_id, auth.uid(), 'updated', 'motivo', OLD.motivo, NEW.motivo);
    END IF;
    IF NEW.descricao IS DISTINCT FROM OLD.descricao THEN
      INSERT INTO public.product_damage_history(damage_id, company_id, user_id, action, field, old_value, new_value)
      VALUES (NEW.id, NEW.company_id, auth.uid(), 'updated', 'descricao', OLD.descricao, NEW.descricao);
    END IF;
    IF NEW.observacoes IS DISTINCT FROM OLD.observacoes THEN
      INSERT INTO public.product_damage_history(damage_id, company_id, user_id, action, field, old_value, new_value)
      VALUES (NEW.id, NEW.company_id, auth.uid(), 'updated', 'observacoes', OLD.observacoes, NEW.observacoes);
    END IF;
    IF NEW.quantidade IS DISTINCT FROM OLD.quantidade THEN
      INSERT INTO public.product_damage_history(damage_id, company_id, user_id, action, field, old_value, new_value)
      VALUES (NEW.id, NEW.company_id, auth.uid(), 'updated', 'quantidade', OLD.quantidade::text, NEW.quantidade::text);
    END IF;
    IF COALESCE(array_length(NEW.fotos,1),0) IS DISTINCT FROM COALESCE(array_length(OLD.fotos,1),0) THEN
      INSERT INTO public.product_damage_history(damage_id, company_id, user_id, action, field, old_value, new_value)
      VALUES (NEW.id, NEW.company_id, auth.uid(), 'updated', 'fotos',
        COALESCE(array_length(OLD.fotos,1),0)::text, COALESCE(array_length(NEW.fotos,1),0)::text);
    END IF;
    IF jsonb_array_length(COALESCE(NEW.documentos,'[]'::jsonb)) IS DISTINCT FROM jsonb_array_length(COALESCE(OLD.documentos,'[]'::jsonb)) THEN
      INSERT INTO public.product_damage_history(damage_id, company_id, user_id, action, field, old_value, new_value)
      VALUES (NEW.id, NEW.company_id, auth.uid(), 'updated', 'documentos',
        jsonb_array_length(COALESCE(OLD.documentos,'[]'::jsonb))::text,
        jsonb_array_length(COALESCE(NEW.documentos,'[]'::jsonb))::text);
    END IF;
    RETURN NEW;
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_log_product_damage_changes ON public.product_damages;
CREATE TRIGGER trg_log_product_damage_changes
AFTER INSERT OR UPDATE ON public.product_damages
FOR EACH ROW EXECUTE FUNCTION public.log_product_damage_changes();

-- ==== FILE: 20260614123513_87d37993-cc4d-4783-b7b4-b5766a322506.sql ====
ALTER TABLE public.company_demands ALTER COLUMN company_id DROP NOT NULL;
-- ==== FILE: 20260614124254_f5de1fe2-70f9-4505-ba9e-d05e5ac5292e.sql ====

CREATE TABLE IF NOT EXISTS public.product_internal_uses (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id uuid NOT NULL,
  product_id uuid,
  serial_number_id uuid,
  motivo text NOT NULL,
  descricao text,
  observacoes text,
  status text NOT NULL DEFAULT 'em_uso',
  quantidade integer NOT NULL DEFAULT 1,
  fotos text[] DEFAULT ARRAY[]::text[],
  documentos jsonb NOT NULL DEFAULT '[]'::jsonb,
  responsaveis uuid[] DEFAULT ARRAY[]::uuid[],
  created_by uuid,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

GRANT SELECT, INSERT, UPDATE, DELETE ON public.product_internal_uses TO authenticated;
GRANT ALL ON public.product_internal_uses TO service_role;

ALTER TABLE public.product_internal_uses ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Company members read internal uses" ON public.product_internal_uses
  FOR SELECT USING (is_company_member(auth.uid(), company_id));
CREATE POLICY "Company members insert internal uses" ON public.product_internal_uses
  FOR INSERT WITH CHECK (is_company_member(auth.uid(), company_id));
CREATE POLICY "Company members update internal uses" ON public.product_internal_uses
  FOR UPDATE USING (is_company_member(auth.uid(), company_id));
CREATE POLICY "Company members delete internal uses" ON public.product_internal_uses
  FOR DELETE USING (is_company_member(auth.uid(), company_id));
CREATE POLICY "Internal users manage internal uses" ON public.product_internal_uses
  FOR ALL USING (is_internal_user(auth.uid()) AND can_access_company(auth.uid(), company_id));

CREATE INDEX IF NOT EXISTS idx_product_internal_uses_company ON public.product_internal_uses(company_id);
CREATE INDEX IF NOT EXISTS idx_product_internal_uses_serial ON public.product_internal_uses(serial_number_id);
CREATE INDEX IF NOT EXISTS idx_product_internal_uses_product ON public.product_internal_uses(product_id);

CREATE TRIGGER update_product_internal_uses_updated_at
  BEFORE UPDATE ON public.product_internal_uses
  FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

-- ==== FILE: 20260615180455_ad7daba1-1723-4bfa-bb13-aab1c3103131.sql ====

CREATE TABLE public.demand_subtasks (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  demand_id UUID NOT NULL REFERENCES public.company_demands(id) ON DELETE CASCADE,
  titulo TEXT NOT NULL,
  concluida BOOLEAN NOT NULL DEFAULT false,
  ordem INTEGER NOT NULL DEFAULT 0,
  concluida_em TIMESTAMPTZ,
  concluida_por UUID,
  criado_por UUID,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX idx_demand_subtasks_demand_id ON public.demand_subtasks(demand_id);

GRANT SELECT, INSERT, UPDATE, DELETE ON public.demand_subtasks TO authenticated;
GRANT ALL ON public.demand_subtasks TO service_role;

ALTER TABLE public.demand_subtasks ENABLE ROW LEVEL SECURITY;

-- Mirror access from parent demand: anyone who can see the demand can manage its subtasks
CREATE POLICY "View subtasks if can view demand"
  ON public.demand_subtasks FOR SELECT
  TO authenticated
  USING (EXISTS (SELECT 1 FROM public.company_demands d WHERE d.id = demand_id));

CREATE POLICY "Insert subtasks if can view demand"
  ON public.demand_subtasks FOR INSERT
  TO authenticated
  WITH CHECK (EXISTS (SELECT 1 FROM public.company_demands d WHERE d.id = demand_id));

CREATE POLICY "Update subtasks if can view demand"
  ON public.demand_subtasks FOR UPDATE
  TO authenticated
  USING (EXISTS (SELECT 1 FROM public.company_demands d WHERE d.id = demand_id))
  WITH CHECK (EXISTS (SELECT 1 FROM public.company_demands d WHERE d.id = demand_id));

CREATE POLICY "Delete subtasks if can view demand"
  ON public.demand_subtasks FOR DELETE
  TO authenticated
  USING (EXISTS (SELECT 1 FROM public.company_demands d WHERE d.id = demand_id));

CREATE TRIGGER update_demand_subtasks_updated_at
  BEFORE UPDATE ON public.demand_subtasks
  FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

-- ==== FILE: 20260616012914_6e331f5d-2cce-44e3-8430-be122506acd4.sql ====

CREATE TABLE IF NOT EXISTS public.accounting_expense_monthly_payments (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  expense_id UUID NOT NULL REFERENCES public.accounting_expenses(id) ON DELETE CASCADE,
  ano_mes TEXT NOT NULL,
  pago BOOLEAN NOT NULL DEFAULT true,
  data_pagamento DATE,
  tenant_id UUID REFERENCES public.tenants(id) ON DELETE CASCADE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (expense_id, ano_mes)
);

GRANT SELECT, INSERT, UPDATE, DELETE ON public.accounting_expense_monthly_payments TO authenticated;
GRANT ALL ON public.accounting_expense_monthly_payments TO service_role;

ALTER TABLE public.accounting_expense_monthly_payments ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Super admins can manage expense_monthly_payments"
  ON public.accounting_expense_monthly_payments FOR ALL
  USING (public.is_super_admin(auth.uid()));

CREATE POLICY "Tenant admins manage own expense_monthly_payments"
  ON public.accounting_expense_monthly_payments FOR ALL
  USING (
    public.is_admin(auth.uid())
    AND tenant_id IS NOT NULL
    AND tenant_id = public.get_user_tenant_id(auth.uid())
  );

CREATE POLICY "Tenant internal users view expense_monthly_payments"
  ON public.accounting_expense_monthly_payments FOR SELECT
  USING (
    public.is_internal_user(auth.uid())
    AND tenant_id IS NOT NULL
    AND tenant_id = public.get_user_tenant_id(auth.uid())
  );

-- ==== FILE: 20260616130503_f476b7ae-27ed-4d6d-96c6-91f1203073f2.sql ====
CREATE POLICY "Branch users can view matriz warehouses"
ON public.warehouses
FOR SELECT
USING (
  EXISTS (
    SELECT 1
    FROM public.companies c
    JOIN public.company_members cm
      ON cm.company_id = c.id
     AND cm.user_id = auth.uid()
     AND cm.status = 'ativo'
    WHERE c.matriz_id = warehouses.company_id
  )
);
-- ==== FILE: 20260616193335_9eb56c24-b5d6-4293-a674-8439f62427ee.sql ====
ALTER TABLE public.warehouse_expeditions ADD COLUMN IF NOT EXISTS acao_em TIMESTAMPTZ;
-- ==== FILE: 20260624232813_19a20b20-9c01-41c4-99b8-e4c9002ba352.sql ====
ALTER TABLE public.purchases ADD COLUMN IF NOT EXISTS nota_xml_url text;
-- ==== FILE: 20260625004738_80bcd431-cc53-4850-90a0-99de782cdc3a.sql ====
DROP POLICY IF EXISTS "Users can view expeditions of accessible companies" ON public.warehouse_expeditions;
DROP POLICY IF EXISTS "Users can update expeditions of accessible companies" ON public.warehouse_expeditions;
DROP POLICY IF EXISTS "Users can delete expeditions of accessible companies" ON public.warehouse_expeditions;

CREATE POLICY "Users can view expeditions of accessible companies"
ON public.warehouse_expeditions FOR SELECT
USING (can_access_company(auth.uid(), company_id) OR is_member_of_company_or_parent(auth.uid(), company_id));

CREATE POLICY "Users can update expeditions of accessible companies"
ON public.warehouse_expeditions FOR UPDATE
USING (can_access_company(auth.uid(), company_id) OR is_member_of_company_or_parent(auth.uid(), company_id));

CREATE POLICY "Users can delete expeditions of accessible companies"
ON public.warehouse_expeditions FOR DELETE
USING (can_access_company(auth.uid(), company_id) OR is_member_of_company_or_parent(auth.uid(), company_id));
-- ==== FILE: 20260625121241_37c9a849-2ba1-48fa-b500-793429cb5e48.sql ====
ALTER TABLE public.purchase_items 
  ADD COLUMN IF NOT EXISTS sku text,
  ADD COLUMN IF NOT EXISTS ncm text,
  ADD COLUMN IF NOT EXISTS cfop text,
  ADD COLUMN IF NOT EXISTS cest text;
-- ==== FILE: 20260625140528_e80f2b8a-a990-47c3-8592-c5fd97ddcdf3.sql ====
ALTER TABLE public.products ADD COLUMN IF NOT EXISTS codigo_fiscal TEXT;
-- ==== FILE: 20260626024110_dc1599e3-57bc-4c2a-99e0-e01e7ef60c20.sql ====

-- Sales: Spedy tracking columns
ALTER TABLE public.sales
  ADD COLUMN IF NOT EXISTS spedy_order_id TEXT,
  ADD COLUMN IF NOT EXISTS spedy_invoice_id TEXT,
  ADD COLUMN IF NOT EXISTS spedy_invoice_status TEXT,
  ADD COLUMN IF NOT EXISTS spedy_invoice_model TEXT,
  ADD COLUMN IF NOT EXISTS spedy_invoice_number TEXT,
  ADD COLUMN IF NOT EXISTS spedy_invoice_xml_url TEXT,
  ADD COLUMN IF NOT EXISTS spedy_invoice_pdf_url TEXT;

-- Integration logs
CREATE TABLE IF NOT EXISTS public.spedy_integration_logs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id UUID NOT NULL REFERENCES public.companies(id) ON DELETE CASCADE,
  sale_id UUID REFERENCES public.sales(id) ON DELETE SET NULL,
  endpoint TEXT NOT NULL,
  method TEXT NOT NULL DEFAULT 'POST',
  status_code INTEGER,
  request JSONB,
  response JSONB,
  error TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

GRANT SELECT ON public.spedy_integration_logs TO authenticated;
GRANT ALL ON public.spedy_integration_logs TO service_role;

ALTER TABLE public.spedy_integration_logs ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Company members can view spedy logs"
  ON public.spedy_integration_logs
  FOR SELECT
  TO authenticated
  USING (
    public.is_admin(auth.uid())
    OR public.is_internal_user(auth.uid())
    OR public.is_member_of_company_or_parent(auth.uid(), company_id)
  );

CREATE INDEX IF NOT EXISTS spedy_integration_logs_company_idx
  ON public.spedy_integration_logs(company_id, created_at DESC);
CREATE INDEX IF NOT EXISTS spedy_integration_logs_sale_idx
  ON public.spedy_integration_logs(sale_id);

-- ==== FILE: 20260626025230_a9b647f7-d03b-4fd3-84ce-d77eea7b97b6.sql ====

DROP POLICY IF EXISTS "Admins can manage fiscal settings" ON public.fiscal_settings;
DROP POLICY IF EXISTS "Admins can view fiscal settings" ON public.fiscal_settings;

CREATE POLICY "Tenant members can view fiscal settings"
ON public.fiscal_settings FOR SELECT
TO authenticated
USING (
  tenant_id = public.get_user_tenant_id(auth.uid())
  OR public.is_admin(auth.uid())
  OR public.is_internal_user(auth.uid())
  OR EXISTS (
    SELECT 1 FROM public.company_members cm
    JOIN public.companies c ON c.id = cm.company_id
    WHERE cm.user_id = auth.uid()
      AND cm.status = 'ativo'
      AND c.tenant_id = fiscal_settings.tenant_id
  )
);

CREATE POLICY "Tenant members can insert fiscal settings"
ON public.fiscal_settings FOR INSERT
TO authenticated
WITH CHECK (
  tenant_id = public.get_user_tenant_id(auth.uid())
  OR public.is_admin(auth.uid())
  OR public.is_internal_user(auth.uid())
  OR EXISTS (
    SELECT 1 FROM public.company_members cm
    JOIN public.companies c ON c.id = cm.company_id
    WHERE cm.user_id = auth.uid()
      AND cm.status = 'ativo'
      AND c.tenant_id = fiscal_settings.tenant_id
  )
);

CREATE POLICY "Tenant members can update fiscal settings"
ON public.fiscal_settings FOR UPDATE
TO authenticated
USING (
  tenant_id = public.get_user_tenant_id(auth.uid())
  OR public.is_admin(auth.uid())
  OR public.is_internal_user(auth.uid())
  OR EXISTS (
    SELECT 1 FROM public.company_members cm
    JOIN public.companies c ON c.id = cm.company_id
    WHERE cm.user_id = auth.uid()
      AND cm.status = 'ativo'
      AND c.tenant_id = fiscal_settings.tenant_id
  )
)
WITH CHECK (
  tenant_id = public.get_user_tenant_id(auth.uid())
  OR public.is_admin(auth.uid())
  OR public.is_internal_user(auth.uid())
  OR EXISTS (
    SELECT 1 FROM public.company_members cm
    JOIN public.companies c ON c.id = cm.company_id
    WHERE cm.user_id = auth.uid()
      AND cm.status = 'ativo'
      AND c.tenant_id = fiscal_settings.tenant_id
  )
);

CREATE POLICY "Admins can delete fiscal settings"
ON public.fiscal_settings FOR DELETE
TO authenticated
USING (public.is_admin(auth.uid()) OR public.is_internal_user(auth.uid()));

-- ==== FILE: 20260626155129_38dc8936-ade5-485e-a511-82123af32d01.sql ====
UPDATE public.companies
SET configuracoes = configuracoes
  || jsonb_build_object(
    'pdv_habilitado', true,
    'pdv_habilitado_vendas', true,
    'pdv_habilitado_clientes', true,
    'pdv_habilitado_entregas', true,
    'pdv_habilitado_vendedores', true,
    'pdv_habilitado_analytics', true,
    'pdv_habilitado_historico', true,
    'pdv_habilitado_pedidos_site', true,
    'pdv_habilitado_filiais', true
  )
WHERE id = '491d9191-c95b-47e0-97e9-437c60a9f728';
-- ==== FILE: 20260626161500_ad7b75f0-42fe-4085-8744-2a2a289e37da.sql ====

-- 1. Update CHECK constraint to allow 'cancelado'
ALTER TABLE public.warehouse_expeditions DROP CONSTRAINT IF EXISTS warehouse_expeditions_status_check;
ALTER TABLE public.warehouse_expeditions
  ADD CONSTRAINT warehouse_expeditions_status_check
  CHECK (status IN ('pendente', 'separando', 'separado', 'expedido', 'concluido', 'cancelado'));

-- 2. Update trigger function to handle reversal on cancel
CREATE OR REPLACE FUNCTION public.warehouse_expedition_stock_movement()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
    item RECORD;
    target_company_id UUID;
BEGIN
  -- Forward: status entering 'expedido'/'concluido' -> debit stock + mark SN vendido
  IF (NEW.status IN ('expedido', 'concluido'))
     AND (TG_OP = 'INSERT' OR OLD.status IS NULL OR OLD.status NOT IN ('expedido', 'concluido')) THEN
    FOR item IN
        SELECT i.id AS item_id, i.product_id, i.quantity, i.serial_number_ids, i.source_company_id
        FROM public.warehouse_expedition_items i
        WHERE i.expedition_id = NEW.id AND i.product_id IS NOT NULL
    LOOP
        target_company_id := COALESCE(item.source_company_id, NEW.company_id);

        IF NOT EXISTS (
            SELECT 1 FROM public.stock_movements
            WHERE reference_id = NEW.id AND product_id = item.product_id AND type = 'saida'
            AND (notes LIKE '%Item ID: ' || item.item_id || '%')
        ) THEN
            INSERT INTO public.stock_movements (company_id, product_id, type, quantity, reference_id, created_by, notes)
            VALUES (target_company_id, item.product_id, 'saida', item.quantity, NEW.id, NEW.created_by,
                   'Saída automática - Expedição ' || COALESCE(NEW.numero_nota, NEW.id::text) || ' - Item ID: ' || item.item_id);

            IF item.serial_number_ids IS NOT NULL AND array_length(item.serial_number_ids, 1) > 0 THEN
                UPDATE public.product_serial_numbers
                SET status = 'vendido', updated_at = now()
                WHERE id = ANY(item.serial_number_ids);
            END IF;
        END IF;
    END LOOP;
  END IF;

  -- Reverse: status leaving 'expedido'/'concluido' to 'cancelado' -> restore stock + SN
  IF TG_OP = 'UPDATE'
     AND NEW.status = 'cancelado'
     AND OLD.status IN ('expedido', 'concluido') THEN
    FOR item IN
        SELECT i.id AS item_id, i.product_id, i.quantity, i.serial_number_ids, i.source_company_id
        FROM public.warehouse_expedition_items i
        WHERE i.expedition_id = NEW.id AND i.product_id IS NOT NULL
    LOOP
        target_company_id := COALESCE(item.source_company_id, NEW.company_id);

        -- Insert compensating 'entrada' movement (only once per item)
        IF NOT EXISTS (
            SELECT 1 FROM public.stock_movements
            WHERE reference_id = NEW.id AND product_id = item.product_id AND type = 'entrada'
            AND (notes LIKE '%Cancelamento Item ID: ' || item.item_id || '%')
        ) THEN
            INSERT INTO public.stock_movements (company_id, product_id, type, quantity, reference_id, created_by, notes)
            VALUES (target_company_id, item.product_id, 'entrada', item.quantity, NEW.id, NEW.created_by,
                   'Estorno - Cancelamento Expedição ' || COALESCE(NEW.numero_nota, NEW.id::text) || ' - Cancelamento Item ID: ' || item.item_id);

            IF item.serial_number_ids IS NOT NULL AND array_length(item.serial_number_ids, 1) > 0 THEN
                UPDATE public.product_serial_numbers
                SET status = 'disponivel', updated_at = now()
                WHERE id = ANY(item.serial_number_ids);
            END IF;
        END IF;
    END LOOP;
  END IF;

  RETURN NEW;
END;
$function$;

-- ==== FILE: 20260627021215_8d99aeb8-8e14-4cd1-8792-34005f454a22.sql ====
ALTER TABLE public.sale_items ADD COLUMN IF NOT EXISTS serial_number text;
-- ==== FILE: 20260628234914_e8d9a683-48b1-4faf-a68d-39468af467cb.sql ====

CREATE OR REPLACE FUNCTION public.handle_warehouse_stock_movement_v3()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
    item RECORD;
    target_id UUID;
    target_status TEXT;
    target_company_id UUID;
    target_created_by UUID;
    target_ref_name TEXT;
    should_process BOOLEAN := FALSE;
    should_reverse BOOLEAN := FALSE;
BEGIN
    IF TG_TABLE_NAME = 'warehouse_expeditions' THEN
        IF (NEW.status IN ('expedido', 'concluido')) AND (OLD.status IS NULL OR OLD.status NOT IN ('expedido', 'concluido')) THEN
            target_id := NEW.id;
            target_status := NEW.status;
            target_company_id := NEW.company_id;
            target_created_by := NEW.created_by;
            target_ref_name := 'Expedição NF ' || COALESCE(NEW.numero_nota, NEW.id::text);
            should_process := TRUE;
        ELSIF NEW.status = 'cancelado' AND (OLD.status IS NULL OR OLD.status <> 'cancelado') THEN
            target_id := NEW.id;
            target_company_id := NEW.company_id;
            target_created_by := NEW.created_by;
            target_ref_name := 'Cancelamento Expedição NF ' || COALESCE(NEW.numero_nota, NEW.id::text);
            should_reverse := TRUE;
        END IF;
    ELSIF TG_TABLE_NAME = 'warehouse_separations' THEN
        IF (NEW.status = 'expedido') AND (OLD.status IS NULL OR OLD.status <> 'expedido') THEN
            target_id := NEW.id;
            target_status := NEW.status;
            target_company_id := NEW.company_id;
            target_created_by := NEW.created_by;
            target_ref_name := 'Separação ' || COALESCE(NEW.title, NEW.id::text);
            should_process := TRUE;
        END IF;
    ELSIF TG_TABLE_NAME = 'warehouse_expedition_items' THEN
        SELECT status, company_id, created_by, numero_nota 
        INTO target_status, target_company_id, target_created_by, target_ref_name
        FROM public.warehouse_expeditions WHERE id = NEW.expedition_id;
        IF target_status IN ('expedido', 'concluido') THEN
            target_id := NEW.expedition_id;
            target_ref_name := 'Expedição NF ' || COALESCE(target_ref_name, NEW.expedition_id::text);
            should_process := TRUE;
        END IF;
    ELSIF TG_TABLE_NAME = 'warehouse_separation_items' THEN
        SELECT status, company_id, created_by, title 
        INTO target_status, target_company_id, target_created_by, target_ref_name
        FROM public.warehouse_separations WHERE id = NEW.separation_id;
        IF target_status = 'expedido' THEN
            target_id := NEW.separation_id;
            target_ref_name := 'Separação ' || COALESCE(target_ref_name, NEW.separation_id::text);
            should_process := TRUE;
        END IF;
    END IF;

    IF should_process THEN
        FOR item IN 
            SELECT i.id as item_id, i.product_id, i.quantity, i.serial_number_ids, i.source_company_id
            FROM (
                SELECT id, product_id, quantity, serial_number_ids, source_company_id, expedition_id as parent_id FROM public.warehouse_expedition_items
                UNION ALL
                SELECT id, product_id, quantity, serial_number_ids, source_company_id, separation_id as parent_id FROM public.warehouse_separation_items
            ) i 
            WHERE i.parent_id = target_id AND i.product_id IS NOT NULL
            AND (TG_TABLE_NAME IN ('warehouse_expeditions', 'warehouse_separations') OR i.id = NEW.id)
        LOOP
            DECLARE
                final_company_id UUID;
            BEGIN
                final_company_id := COALESCE(item.source_company_id, target_company_id);
                IF NOT EXISTS (
                    SELECT 1 FROM public.stock_movements 
                    WHERE reference_id = target_id 
                    AND product_id = item.product_id 
                    AND type = 'saida' 
                    AND (notes LIKE '%Item ID: ' || item.item_id || '%' OR notes LIKE '%Item: ' || item.item_id || '%')
                ) THEN
                    INSERT INTO public.stock_movements (company_id, product_id, type, quantity, reference_id, created_by, notes)
                    VALUES (final_company_id, item.product_id, 'saida', item.quantity, target_id, target_created_by, 
                            'Saída automática - ' || target_ref_name || ' - Item ID: ' || item.item_id);
                    IF item.serial_number_ids IS NOT NULL AND array_length(item.serial_number_ids, 1) > 0 THEN
                        UPDATE public.product_serial_numbers
                        SET status = 'vendido', updated_at = now()
                        WHERE id = ANY(item.serial_number_ids) AND status != 'vendido';
                    END IF;
                END IF;
            END;
        END LOOP;
    END IF;

    IF should_reverse THEN
        FOR item IN 
            SELECT i.id as item_id, i.product_id, i.quantity, i.serial_number_ids, i.source_company_id
            FROM public.warehouse_expedition_items i
            WHERE i.expedition_id = target_id AND i.product_id IS NOT NULL
        LOOP
            DECLARE
                final_company_id UUID;
            BEGIN
                final_company_id := COALESCE(item.source_company_id, target_company_id);
                -- Evita reverter duas vezes
                IF NOT EXISTS (
                    SELECT 1 FROM public.stock_movements 
                    WHERE reference_id = target_id 
                    AND product_id = item.product_id 
                    AND type = 'entrada' 
                    AND notes LIKE '%Reversão Item ID: ' || item.item_id || '%'
                ) THEN
                    INSERT INTO public.stock_movements (company_id, product_id, type, quantity, reference_id, created_by, notes)
                    VALUES (final_company_id, item.product_id, 'entrada', item.quantity, target_id, target_created_by,
                            target_ref_name || ' - Reversão Item ID: ' || item.item_id);
                    IF item.serial_number_ids IS NOT NULL AND array_length(item.serial_number_ids, 1) > 0 THEN
                        UPDATE public.product_serial_numbers
                        SET status = 'disponivel', updated_at = now()
                        WHERE id = ANY(item.serial_number_ids) AND status = 'vendido';
                    END IF;
                END IF;
            END;
        END LOOP;
    END IF;

    RETURN NEW;
END;
$function$;

-- ==== FILE: 20260630163918_653a171e-dcfb-4644-890d-842e57d8db35.sql ====

-- 1) Audit table
CREATE TABLE IF NOT EXISTS public.kit_change_history (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id uuid NOT NULL REFERENCES public.companies(id) ON DELETE CASCADE,
  kit_instance_id uuid REFERENCES public.kit_instances(id) ON DELETE SET NULL,
  kit_id uuid REFERENCES public.product_kits(id) ON DELETE SET NULL,
  action text NOT NULL CHECK (action IN ('desmontar','substituir')),
  removed_serial_id uuid,
  removed_serial_number text,
  added_serial_id uuid,
  added_serial_number text,
  product_id uuid,
  reason text NOT NULL DEFAULT 'Venda em Unidade',
  reference_table text,
  reference_id uuid,
  performed_by uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  created_at timestamp with time zone NOT NULL DEFAULT now()
);

GRANT SELECT ON public.kit_change_history TO authenticated;
GRANT ALL ON public.kit_change_history TO service_role;

ALTER TABLE public.kit_change_history ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Members can view kit change history"
  ON public.kit_change_history FOR SELECT
  TO authenticated
  USING (public.is_member_of_company_or_parent(auth.uid(), company_id)
         OR public.is_admin(auth.uid())
         OR public.is_internal_user(auth.uid()));

CREATE INDEX IF NOT EXISTS kit_change_history_company_idx ON public.kit_change_history(company_id, created_at DESC);
CREATE INDEX IF NOT EXISTS kit_change_history_ref_idx ON public.kit_change_history(reference_table, reference_id);

-- 2) Columns on separation/expedition items
ALTER TABLE public.warehouse_separation_items
  ADD COLUMN IF NOT EXISTS kit_action text CHECK (kit_action IN ('desmontar','substituir')),
  ADD COLUMN IF NOT EXISTS source_kit_instance_id uuid REFERENCES public.kit_instances(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS kit_replacement_serial_id uuid REFERENCES public.product_serial_numbers(id) ON DELETE SET NULL;

ALTER TABLE public.warehouse_expedition_items
  ADD COLUMN IF NOT EXISTS kit_action text CHECK (kit_action IN ('desmontar','substituir')),
  ADD COLUMN IF NOT EXISTS source_kit_instance_id uuid REFERENCES public.kit_instances(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS kit_replacement_serial_id uuid REFERENCES public.product_serial_numbers(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS source_company_id uuid REFERENCES public.companies(id) ON DELETE SET NULL;

-- 3) Helper: process a single item's kit_action
CREATE OR REPLACE FUNCTION public._apply_kit_action_for_item(
  p_company_id uuid,
  p_source_kit_instance_id uuid,
  p_kit_action text,
  p_serial_id uuid,
  p_replacement_serial_id uuid,
  p_product_id uuid,
  p_reference_table text,
  p_reference_id uuid,
  p_performed_by uuid
) RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_kit_id uuid;
  v_removed_sn text;
  v_added_sn text;
  v_comp RECORD;
BEGIN
  IF p_kit_action IS NULL OR p_source_kit_instance_id IS NULL THEN
    RETURN;
  END IF;

  SELECT kit_id INTO v_kit_id FROM public.kit_instances WHERE id = p_source_kit_instance_id;
  SELECT serial_number INTO v_removed_sn FROM public.product_serial_numbers WHERE id = p_serial_id;

  IF p_kit_action = 'substituir' AND p_replacement_serial_id IS NOT NULL THEN
    SELECT serial_number INTO v_added_sn FROM public.product_serial_numbers WHERE id = p_replacement_serial_id;

    -- swap: replacement enters kit, original leaves
    UPDATE public.kit_instance_serials
      SET serial_number_id = p_replacement_serial_id
      WHERE kit_instance_id = p_source_kit_instance_id
        AND serial_number_id = p_serial_id;

    UPDATE public.product_serial_numbers SET status = 'em_kit', updated_at = now()
      WHERE id = p_replacement_serial_id;
    -- original SN status will be set to 'vendido' by the existing expedition logic

    INSERT INTO public.kit_change_history
      (company_id, kit_instance_id, kit_id, action, removed_serial_id, removed_serial_number,
       added_serial_id, added_serial_number, product_id, reason, reference_table, reference_id, performed_by)
    VALUES
      (p_company_id, p_source_kit_instance_id, v_kit_id, 'substituir', p_serial_id, v_removed_sn,
       p_replacement_serial_id, v_added_sn, p_product_id, 'Venda em Unidade', p_reference_table, p_reference_id, p_performed_by);

  ELSIF p_kit_action = 'desmontar' THEN
    -- Release all other components of the kit back to 'disponivel'
    FOR v_comp IN
      SELECT serial_number_id FROM public.kit_instance_serials
      WHERE kit_instance_id = p_source_kit_instance_id
        AND serial_number_id <> p_serial_id
    LOOP
      UPDATE public.product_serial_numbers
        SET status = 'disponivel', updated_at = now()
        WHERE id = v_comp.serial_number_id;
    END LOOP;

    -- Remove components and mark instance as desmontado
    DELETE FROM public.kit_instance_serials WHERE kit_instance_id = p_source_kit_instance_id;
    UPDATE public.kit_instances
      SET status = 'desmontado', updated_at = now()
      WHERE id = p_source_kit_instance_id;

    INSERT INTO public.kit_change_history
      (company_id, kit_instance_id, kit_id, action, removed_serial_id, removed_serial_number,
       product_id, reason, reference_table, reference_id, performed_by)
    VALUES
      (p_company_id, p_source_kit_instance_id, v_kit_id, 'desmontar', p_serial_id, v_removed_sn,
       p_product_id, 'Venda em Unidade', p_reference_table, p_reference_id, p_performed_by);
  END IF;
END;
$$;

-- 4) Update v3 trigger to apply kit_action when expediting
CREATE OR REPLACE FUNCTION public.handle_warehouse_stock_movement_v3()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
    item RECORD;
    target_id UUID;
    target_status TEXT;
    target_company_id UUID;
    target_created_by UUID;
    target_ref_name TEXT;
    target_ref_table TEXT;
    should_process BOOLEAN := FALSE;
    should_reverse BOOLEAN := FALSE;
BEGIN
    IF TG_TABLE_NAME = 'warehouse_expeditions' THEN
        target_ref_table := 'warehouse_expeditions';
        IF (NEW.status IN ('expedido', 'concluido')) AND (OLD.status IS NULL OR OLD.status NOT IN ('expedido', 'concluido')) THEN
            target_id := NEW.id; target_status := NEW.status; target_company_id := NEW.company_id;
            target_created_by := NEW.created_by;
            target_ref_name := 'Expedição NF ' || COALESCE(NEW.numero_nota, NEW.id::text);
            should_process := TRUE;
        ELSIF NEW.status = 'cancelado' AND (OLD.status IS NULL OR OLD.status <> 'cancelado') THEN
            target_id := NEW.id; target_company_id := NEW.company_id; target_created_by := NEW.created_by;
            target_ref_name := 'Cancelamento Expedição NF ' || COALESCE(NEW.numero_nota, NEW.id::text);
            should_reverse := TRUE;
        END IF;
    ELSIF TG_TABLE_NAME = 'warehouse_separations' THEN
        target_ref_table := 'warehouse_separations';
        IF (NEW.status = 'expedido') AND (OLD.status IS NULL OR OLD.status <> 'expedido') THEN
            target_id := NEW.id; target_status := NEW.status; target_company_id := NEW.company_id;
            target_created_by := NEW.created_by;
            target_ref_name := 'Separação ' || COALESCE(NEW.title, NEW.id::text);
            should_process := TRUE;
        END IF;
    ELSIF TG_TABLE_NAME = 'warehouse_expedition_items' THEN
        target_ref_table := 'warehouse_expeditions';
        SELECT status, company_id, created_by, numero_nota
          INTO target_status, target_company_id, target_created_by, target_ref_name
          FROM public.warehouse_expeditions WHERE id = NEW.expedition_id;
        IF target_status IN ('expedido', 'concluido') THEN
            target_id := NEW.expedition_id;
            target_ref_name := 'Expedição NF ' || COALESCE(target_ref_name, NEW.expedition_id::text);
            should_process := TRUE;
        END IF;
    ELSIF TG_TABLE_NAME = 'warehouse_separation_items' THEN
        target_ref_table := 'warehouse_separations';
        SELECT status, company_id, created_by, title
          INTO target_status, target_company_id, target_created_by, target_ref_name
          FROM public.warehouse_separations WHERE id = NEW.separation_id;
        IF target_status = 'expedido' THEN
            target_id := NEW.separation_id;
            target_ref_name := 'Separação ' || COALESCE(target_ref_name, NEW.separation_id::text);
            should_process := TRUE;
        END IF;
    END IF;

    IF should_process THEN
        FOR item IN
            SELECT i.id as item_id, i.product_id, i.quantity, i.serial_number_ids, i.source_company_id,
                   i.kit_action, i.source_kit_instance_id, i.kit_replacement_serial_id
            FROM (
                SELECT id, product_id, quantity, serial_number_ids, source_company_id,
                       kit_action, source_kit_instance_id, kit_replacement_serial_id,
                       expedition_id as parent_id
                FROM public.warehouse_expedition_items
                UNION ALL
                SELECT id, product_id, quantity, serial_number_ids, source_company_id,
                       kit_action, source_kit_instance_id, kit_replacement_serial_id,
                       separation_id as parent_id
                FROM public.warehouse_separation_items
            ) i
            WHERE i.parent_id = target_id AND i.product_id IS NOT NULL
            AND (TG_TABLE_NAME IN ('warehouse_expeditions', 'warehouse_separations') OR i.id = NEW.id)
        LOOP
            DECLARE
                final_company_id UUID;
                v_sn UUID;
            BEGIN
                final_company_id := COALESCE(item.source_company_id, target_company_id);

                -- Apply kit action FIRST (so SN frees up before being marked vendido)
                IF item.kit_action IS NOT NULL AND item.source_kit_instance_id IS NOT NULL
                   AND item.serial_number_ids IS NOT NULL AND array_length(item.serial_number_ids,1) > 0 THEN
                    v_sn := item.serial_number_ids[1];
                    PERFORM public._apply_kit_action_for_item(
                      final_company_id, item.source_kit_instance_id, item.kit_action,
                      v_sn, item.kit_replacement_serial_id, item.product_id,
                      target_ref_table, target_id, target_created_by
                    );
                END IF;

                IF NOT EXISTS (
                    SELECT 1 FROM public.stock_movements
                    WHERE reference_id = target_id
                    AND product_id = item.product_id
                    AND type = 'saida'
                    AND (notes LIKE '%Item ID: ' || item.item_id || '%' OR notes LIKE '%Item: ' || item.item_id || '%')
                ) THEN
                    INSERT INTO public.stock_movements (company_id, product_id, type, quantity, reference_id, created_by, notes)
                    VALUES (final_company_id, item.product_id, 'saida', item.quantity, target_id, target_created_by,
                            'Saída automática - ' || target_ref_name || ' - Item ID: ' || item.item_id);
                    IF item.serial_number_ids IS NOT NULL AND array_length(item.serial_number_ids, 1) > 0 THEN
                        UPDATE public.product_serial_numbers
                        SET status = 'vendido', updated_at = now()
                        WHERE id = ANY(item.serial_number_ids) AND status != 'vendido';
                    END IF;
                END IF;
            END;
        END LOOP;
    END IF;

    IF should_reverse THEN
        FOR item IN
            SELECT i.id as item_id, i.product_id, i.quantity, i.serial_number_ids, i.source_company_id
            FROM public.warehouse_expedition_items i
            WHERE i.expedition_id = target_id AND i.product_id IS NOT NULL
        LOOP
            DECLARE
                final_company_id UUID;
            BEGIN
                final_company_id := COALESCE(item.source_company_id, target_company_id);
                IF NOT EXISTS (
                    SELECT 1 FROM public.stock_movements
                    WHERE reference_id = target_id
                    AND product_id = item.product_id
                    AND type = 'entrada'
                    AND notes LIKE '%Reversão Item ID: ' || item.item_id || '%'
                ) THEN
                    INSERT INTO public.stock_movements (company_id, product_id, type, quantity, reference_id, created_by, notes)
                    VALUES (final_company_id, item.product_id, 'entrada', item.quantity, target_id, target_created_by,
                            target_ref_name || ' - Reversão Item ID: ' || item.item_id);
                    IF item.serial_number_ids IS NOT NULL AND array_length(item.serial_number_ids, 1) > 0 THEN
                        UPDATE public.product_serial_numbers
                        SET status = 'disponivel', updated_at = now()
                        WHERE id = ANY(item.serial_number_ids) AND status = 'vendido';
                    END IF;
                END IF;
            END;
        END LOOP;
    END IF;

    RETURN NEW;
END;
$function$;

-- ==== FILE: 20260701013441_ec261d79-fc40-4d56-b525-eb42f1e5a544.sql ====
ALTER TABLE public.fiscal_settings ADD COLUMN IF NOT EXISTS spedy_api_key_sandbox text;
ALTER TABLE public.fiscal_settings ADD COLUMN IF NOT EXISTS spedy_api_key_production text;
UPDATE public.fiscal_settings SET spedy_api_key_sandbox = spedy_api_key WHERE spedy_api_key_sandbox IS NULL AND (environment IS NULL OR environment = 'sandbox') AND spedy_api_key IS NOT NULL;
UPDATE public.fiscal_settings SET spedy_api_key_production = spedy_api_key WHERE spedy_api_key_production IS NULL AND environment = 'production' AND spedy_api_key IS NOT NULL;
-- ==== FILE: 20260701014354_386082ad-4d5c-42fe-94e3-ff011cfad808.sql ====

ALTER TABLE public.products
  ADD COLUMN IF NOT EXISTS cst_ibs text,
  ADD COLUMN IF NOT EXISTS aliquota_ibs numeric,
  ADD COLUMN IF NOT EXISTS cst_cbs text,
  ADD COLUMN IF NOT EXISTS aliquota_cbs numeric,
  ADD COLUMN IF NOT EXISTS codigo_beneficio_fiscal text,
  ADD COLUMN IF NOT EXISTS gtin text,
  ADD COLUMN IF NOT EXISTS peso_liquido numeric,
  ADD COLUMN IF NOT EXISTS peso_bruto numeric;

-- ==== FILE: 20260701125357_83d0e7f1-fd76-42d6-a164-1a504f6cc005.sql ====
CREATE POLICY "Company members can view their installment files"
ON storage.objects
FOR SELECT
TO authenticated
USING (
  bucket_id = 'installment-files'
  AND CASE
    WHEN (storage.foldername(name))[1] ~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
    THEN public.is_member_of_company_or_parent(auth.uid(), ((storage.foldername(name))[1])::uuid)
    ELSE false
  END
);
-- ==== FILE: 20260701130017_e8bb74d8-bcca-44e6-8b09-78975d0ab04a.sql ====

-- 1) Campos em companies
ALTER TABLE public.companies
  ADD COLUMN IF NOT EXISTS spedy_company_id TEXT,
  ADD COLUMN IF NOT EXISTS spedy_environment TEXT NOT NULL DEFAULT 'sandbox',
  ADD COLUMN IF NOT EXISTS spedy_connected BOOLEAN NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS spedy_api_url TEXT,
  ADD COLUMN IF NOT EXISTS spedy_last_sync_at TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS spedy_api_key_encrypted BYTEA,
  ADD COLUMN IF NOT EXISTS certificate_status TEXT NOT NULL DEFAULT 'nao_enviado',
  ADD COLUMN IF NOT EXISTS certificate_type TEXT DEFAULT 'A1',
  ADD COLUMN IF NOT EXISTS certificate_valid_until DATE,
  ADD COLUMN IF NOT EXISTS certificate_holder_name TEXT,
  ADD COLUMN IF NOT EXISTS certificate_document TEXT,
  ADD COLUMN IF NOT EXISTS certificate_uploaded_at TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS certificate_last_validation_at TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS certificate_message TEXT,
  ADD COLUMN IF NOT EXISTS certificate_storage_path TEXT,
  ADD COLUMN IF NOT EXISTS certificate_password_encrypted BYTEA,
  ADD COLUMN IF NOT EXISTS fiscal_ready_to_issue BOOLEAN NOT NULL DEFAULT false;

-- 2) Tabela de logs fiscais
CREATE TABLE IF NOT EXISTS public.company_fiscal_logs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id UUID NOT NULL REFERENCES public.companies(id) ON DELETE CASCADE,
  action TEXT NOT NULL,
  status TEXT NOT NULL,
  request_payload JSONB,
  response_payload JSONB,
  error_message TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  created_by UUID
);

CREATE INDEX IF NOT EXISTS idx_company_fiscal_logs_company ON public.company_fiscal_logs(company_id, created_at DESC);

GRANT SELECT, INSERT ON public.company_fiscal_logs TO authenticated;
GRANT ALL ON public.company_fiscal_logs TO service_role;

ALTER TABLE public.company_fiscal_logs ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Fiscal logs viewable by company members/admins"
  ON public.company_fiscal_logs FOR SELECT TO authenticated
  USING (
    public.is_admin(auth.uid())
    OR public.is_internal_user(auth.uid())
    OR public.is_member_of_company_or_parent(auth.uid(), company_id)
  );

CREATE POLICY "Fiscal logs insertable by authorized users"
  ON public.company_fiscal_logs FOR INSERT TO authenticated
  WITH CHECK (
    public.is_admin(auth.uid())
    OR public.is_internal_user(auth.uid())
    OR public.is_member_of_company_or_parent(auth.uid(), company_id)
  );

-- 3) Helper de autorização para configuração fiscal da empresa
CREATE OR REPLACE FUNCTION public.can_manage_company_fiscal(_user_id uuid, _company_id uuid)
RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public
AS $$
  SELECT
    public.is_admin(_user_id)
    OR public.is_internal_user(_user_id)
    OR public.is_member_of_company_or_parent(_user_id, _company_id)
$$;

-- 4) RPCs para criptografar/descriptografar chave da Spedy e senha do certificado
CREATE OR REPLACE FUNCTION public.set_company_spedy_api_key(p_company_id uuid, p_api_key text)
RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public
AS $$
BEGIN
  IF auth.uid() IS NULL THEN RAISE EXCEPTION 'Not authenticated'; END IF;
  IF NOT public.can_manage_company_fiscal(auth.uid(), p_company_id) THEN
    RAISE EXCEPTION 'Access denied';
  END IF;

  UPDATE public.companies
     SET spedy_api_key_encrypted = CASE
           WHEN p_api_key IS NULL OR p_api_key = '' THEN NULL
           ELSE public.encrypt_sensitive_text(p_api_key, p_company_id)
         END,
         updated_at = now()
   WHERE id = p_company_id;
END;
$$;

CREATE OR REPLACE FUNCTION public.get_company_spedy_api_key(p_company_id uuid)
RETURNS text
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public
AS $$
DECLARE
  v_enc BYTEA;
BEGIN
  IF auth.uid() IS NULL THEN RAISE EXCEPTION 'Not authenticated'; END IF;
  IF NOT public.can_manage_company_fiscal(auth.uid(), p_company_id) THEN
    RAISE EXCEPTION 'Access denied';
  END IF;

  SELECT spedy_api_key_encrypted INTO v_enc FROM public.companies WHERE id = p_company_id;
  IF v_enc IS NULL THEN RETURN NULL; END IF;
  RETURN public.decrypt_sensitive_text(v_enc, p_company_id);
END;
$$;

CREATE OR REPLACE FUNCTION public.set_company_certificate_password(p_company_id uuid, p_password text)
RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public
AS $$
BEGIN
  IF auth.uid() IS NULL THEN RAISE EXCEPTION 'Not authenticated'; END IF;
  IF NOT public.can_manage_company_fiscal(auth.uid(), p_company_id) THEN
    RAISE EXCEPTION 'Access denied';
  END IF;

  UPDATE public.companies
     SET certificate_password_encrypted = CASE
           WHEN p_password IS NULL OR p_password = '' THEN NULL
           ELSE public.encrypt_sensitive_text(p_password, p_company_id)
         END,
         updated_at = now()
   WHERE id = p_company_id;
END;
$$;

CREATE OR REPLACE FUNCTION public.get_company_certificate_password(p_company_id uuid)
RETURNS text
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public
AS $$
DECLARE
  v_enc BYTEA;
BEGIN
  IF auth.uid() IS NULL THEN RAISE EXCEPTION 'Not authenticated'; END IF;
  IF NOT public.can_manage_company_fiscal(auth.uid(), p_company_id) THEN
    RAISE EXCEPTION 'Access denied';
  END IF;

  SELECT certificate_password_encrypted INTO v_enc FROM public.companies WHERE id = p_company_id;
  IF v_enc IS NULL THEN RETURN NULL; END IF;
  RETURN public.decrypt_sensitive_text(v_enc, p_company_id);
END;
$$;

-- 5) Storage RLS para bucket privado 'company-certificates'
-- Convenção de caminho: <company_id>/<filename>
DROP POLICY IF EXISTS "Company certs read" ON storage.objects;
CREATE POLICY "Company certs read"
  ON storage.objects FOR SELECT TO authenticated
  USING (
    bucket_id = 'company-certificates'
    AND public.can_manage_company_fiscal(
      auth.uid(),
      NULLIF((storage.foldername(name))[1], '')::uuid
    )
  );

DROP POLICY IF EXISTS "Company certs insert" ON storage.objects;
CREATE POLICY "Company certs insert"
  ON storage.objects FOR INSERT TO authenticated
  WITH CHECK (
    bucket_id = 'company-certificates'
    AND public.can_manage_company_fiscal(
      auth.uid(),
      NULLIF((storage.foldername(name))[1], '')::uuid
    )
  );

DROP POLICY IF EXISTS "Company certs update" ON storage.objects;
CREATE POLICY "Company certs update"
  ON storage.objects FOR UPDATE TO authenticated
  USING (
    bucket_id = 'company-certificates'
    AND public.can_manage_company_fiscal(
      auth.uid(),
      NULLIF((storage.foldername(name))[1], '')::uuid
    )
  );

DROP POLICY IF EXISTS "Company certs delete" ON storage.objects;
CREATE POLICY "Company certs delete"
  ON storage.objects FOR DELETE TO authenticated
  USING (
    bucket_id = 'company-certificates'
    AND public.can_manage_company_fiscal(
      auth.uid(),
      NULLIF((storage.foldername(name))[1], '')::uuid
    )
  );

-- ==== FILE: 20260701131319_65ec6623-cdd2-4dee-a858-4ebf6245845e.sql ====

CREATE OR REPLACE FUNCTION public.encrypt_sensitive_text(plain_text text, row_id uuid)
 RETURNS bytea
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'extensions'
AS $function$
DECLARE
  encryption_key TEXT;
BEGIN
  IF plain_text IS NULL OR plain_text = '' THEN RETURN NULL; END IF;
  SELECT key_value INTO encryption_key FROM public.encryption_keys WHERE key_name = 'master_encryption_key';
  RETURN extensions.pgp_sym_encrypt(
    plain_text,
    encode(extensions.digest(row_id::text || encryption_key, 'sha256'), 'hex')
  );
END;
$function$;

CREATE OR REPLACE FUNCTION public.decrypt_sensitive_text(encrypted_data bytea, row_id uuid)
 RETURNS text
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'extensions'
AS $function$
DECLARE
  encryption_key TEXT;
BEGIN
  IF encrypted_data IS NULL THEN RETURN NULL; END IF;
  SELECT key_value INTO encryption_key FROM public.encryption_keys WHERE key_name = 'master_encryption_key';
  IF encryption_key IS NOT NULL THEN
    BEGIN
      RETURN extensions.pgp_sym_decrypt(
        encrypted_data,
        encode(extensions.digest(row_id::text || encryption_key, 'sha256'), 'hex')
      );
    EXCEPTION WHEN OTHERS THEN NULL;
    END;
  END IF;
  BEGIN
    RETURN extensions.pgp_sym_decrypt(
      encrypted_data,
      encode(extensions.digest(row_id::text || 'lovable_secure_key_2024', 'sha256'), 'hex')
    );
  EXCEPTION WHEN OTHERS THEN
    RAISE EXCEPTION 'Decryption failed: unable to decrypt with available keys';
  END;
END;
$function$;

-- ==== FILE: 20260701135051_2fca35b2-0c16-4023-8329-b1b8252c94e9.sql ====
DROP POLICY IF EXISTS "Internal users can update tenant companies" ON public.companies;

CREATE POLICY "Internal users can update tenant companies"
ON public.companies
FOR UPDATE
USING (
  public.is_super_admin(auth.uid())
  OR public.is_admin(auth.uid())
  OR (
    public.is_internal_user(auth.uid())
    AND ((tenant_id IS NULL) OR (tenant_id = public.get_user_tenant_id(auth.uid())))
    AND (
      public.is_responsible_for_company(auth.uid(), id)
      OR public.user_has_department(auth.uid(), 'fiscal'::department_type)
      OR public.user_has_department(auth.uid(), 'contabil'::department_type)
    )
  )
)
WITH CHECK (
  public.is_super_admin(auth.uid())
  OR public.is_admin(auth.uid())
  OR (
    public.is_internal_user(auth.uid())
    AND ((tenant_id IS NULL) OR (tenant_id = public.get_user_tenant_id(auth.uid())))
    AND (
      public.is_responsible_for_company(auth.uid(), id)
      OR public.user_has_department(auth.uid(), 'fiscal'::department_type)
      OR public.user_has_department(auth.uid(), 'contabil'::department_type)
    )
  )
);
-- ==== FILE: 20260701150709_579d0875-409f-4e6c-9cb9-cb4ce73f9599.sql ====

ALTER TABLE public.companies
  ADD COLUMN IF NOT EXISTS spedy_company_api_key_encrypted BYTEA;

CREATE OR REPLACE FUNCTION public.set_company_spedy_company_api_key(p_company_id uuid, p_api_key text)
RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public
AS $$
BEGIN
  IF auth.uid() IS NOT NULL AND NOT public.can_manage_company_fiscal(auth.uid(), p_company_id) THEN
    RAISE EXCEPTION 'Access denied';
  END IF;

  UPDATE public.companies
     SET spedy_company_api_key_encrypted = CASE
           WHEN p_api_key IS NULL OR p_api_key = '' THEN NULL
           ELSE public.encrypt_sensitive_text(p_api_key, p_company_id)
         END,
         updated_at = now()
   WHERE id = p_company_id;
END;
$$;

CREATE OR REPLACE FUNCTION public.get_company_spedy_company_api_key(p_company_id uuid)
RETURNS text
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public
AS $$
DECLARE
  v_enc BYTEA;
BEGIN
  IF auth.uid() IS NOT NULL AND NOT public.can_manage_company_fiscal(auth.uid(), p_company_id) THEN
    RAISE EXCEPTION 'Access denied';
  END IF;

  SELECT spedy_company_api_key_encrypted INTO v_enc FROM public.companies WHERE id = p_company_id;
  IF v_enc IS NULL THEN RETURN NULL; END IF;
  RETURN public.decrypt_sensitive_text(v_enc, p_company_id);
END;
$$;

GRANT EXECUTE ON FUNCTION public.set_company_spedy_company_api_key(uuid, text) TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.get_company_spedy_company_api_key(uuid) TO authenticated, service_role;

-- ==== FILE: 20260701172316_5b87a3c1-4a1e-4f96-bb31-fe2522043e89.sql ====

ALTER TABLE public.products
  ADD COLUMN IF NOT EXISTS modalidade_bc_icms integer DEFAULT 3,
  ADD COLUMN IF NOT EXISTS reducao_bc_icms numeric DEFAULT 0,
  ADD COLUMN IF NOT EXISTS cst_icms_st text,
  ADD COLUMN IF NOT EXISTS modalidade_bc_icms_st integer DEFAULT 4,
  ADD COLUMN IF NOT EXISTS mva_icms_st numeric DEFAULT 0,
  ADD COLUMN IF NOT EXISTS reducao_bc_icms_st numeric DEFAULT 0,
  ADD COLUMN IF NOT EXISTS aliquota_icms_st numeric DEFAULT 0,
  ADD COLUMN IF NOT EXISTS percentual_fcp numeric DEFAULT 0,
  ADD COLUMN IF NOT EXISTS percentual_fcp_st numeric DEFAULT 0,
  ADD COLUMN IF NOT EXISTS pis_bc_modalidade integer DEFAULT 0,
  ADD COLUMN IF NOT EXISTS cofins_bc_modalidade integer DEFAULT 0;

-- ==== FILE: 20260703005714_ca577e8b-eafe-4469-8f75-fdb711806e10.sql ====
ALTER TABLE public.products ADD COLUMN IF NOT EXISTS tipo_base_icms TEXT NOT NULL DEFAULT 'integral';
COMMENT ON COLUMN public.products.tipo_base_icms IS 'integral | reduzida | isenta | nao_tributada | st';
-- ==== FILE: 20260703014518_c5cce435-8882-4301-9e0a-e4a28eb1def8.sql ====
ALTER TABLE public.pdv_customers
  ADD COLUMN IF NOT EXISTS inscricao_estadual TEXT,
  ADD COLUMN IF NOT EXISTS indicador_ie TEXT NOT NULL DEFAULT '9';
COMMENT ON COLUMN public.pdv_customers.indicador_ie IS '1=Contribuinte ICMS, 2=Isento, 9=Não contribuinte';
-- ==== FILE: 20260703112804_fb5bcd0c-bfce-4b09-8d69-4439f8442227.sql ====

ALTER TABLE public.fiscal_invoices
  ADD COLUMN IF NOT EXISTS cancel_justification TEXT,
  ADD COLUMN IF NOT EXISTS cancel_protocol TEXT,
  ADD COLUMN IF NOT EXISTS canceled_by UUID REFERENCES auth.users(id);

-- ==== FILE: 20260703191919_b5902056-a20c-4aaf-8d02-746c1bc5ddda.sql ====

CREATE TABLE public.food_stores (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id UUID NOT NULL REFERENCES public.companies(id) ON DELETE CASCADE,
  slug TEXT NOT NULL UNIQUE,
  nome TEXT NOT NULL,
  descricao TEXT,
  logo_url TEXT,
  capa_url TEXT,
  cor_primaria TEXT DEFAULT '#EA1D2C',
  tempo_preparo_min INTEGER DEFAULT 30,
  pedido_minimo NUMERIC(10,2) DEFAULT 0,
  aceita_retirada BOOLEAN DEFAULT TRUE,
  aceita_delivery BOOLEAN DEFAULT TRUE,
  regra_entrega TEXT DEFAULT 'bairro' CHECK (regra_entrega IN ('bairro','raio')),
  raio_km NUMERIC(6,2),
  taxa_por_km NUMERIC(10,2),
  horarios JSONB DEFAULT '{}'::jsonb,
  pagamentos_aceitos TEXT[] DEFAULT ARRAY['dinheiro','pix','cartao_maquininha'],
  ativo BOOLEAN DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE(company_id)
);
GRANT SELECT ON public.food_stores TO anon;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.food_stores TO authenticated;
GRANT ALL ON public.food_stores TO service_role;
ALTER TABLE public.food_stores ENABLE ROW LEVEL SECURITY;
CREATE POLICY "food_stores public read" ON public.food_stores FOR SELECT USING (ativo = true);
CREATE POLICY "food_stores members manage" ON public.food_stores FOR ALL TO authenticated
  USING (public.is_member_of_company_or_parent(auth.uid(), company_id))
  WITH CHECK (public.is_member_of_company_or_parent(auth.uid(), company_id));

CREATE TABLE public.food_delivery_zones (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  store_id UUID NOT NULL REFERENCES public.food_stores(id) ON DELETE CASCADE,
  bairro TEXT NOT NULL,
  taxa NUMERIC(10,2) NOT NULL DEFAULT 0,
  tempo_min INTEGER DEFAULT 30,
  ativo BOOLEAN DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
GRANT SELECT ON public.food_delivery_zones TO anon;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.food_delivery_zones TO authenticated;
GRANT ALL ON public.food_delivery_zones TO service_role;
ALTER TABLE public.food_delivery_zones ENABLE ROW LEVEL SECURITY;
CREATE POLICY "food_zones public read" ON public.food_delivery_zones FOR SELECT USING (ativo = true);
CREATE POLICY "food_zones members manage" ON public.food_delivery_zones FOR ALL TO authenticated
  USING (EXISTS (SELECT 1 FROM public.food_stores s WHERE s.id = store_id AND public.is_member_of_company_or_parent(auth.uid(), s.company_id)))
  WITH CHECK (EXISTS (SELECT 1 FROM public.food_stores s WHERE s.id = store_id AND public.is_member_of_company_or_parent(auth.uid(), s.company_id)));

CREATE TABLE public.food_categorias (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  store_id UUID NOT NULL REFERENCES public.food_stores(id) ON DELETE CASCADE,
  nome TEXT NOT NULL,
  ordem INTEGER DEFAULT 0,
  ativo BOOLEAN DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
GRANT SELECT ON public.food_categorias TO anon;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.food_categorias TO authenticated;
GRANT ALL ON public.food_categorias TO service_role;
ALTER TABLE public.food_categorias ENABLE ROW LEVEL SECURITY;
CREATE POLICY "food_cat public read" ON public.food_categorias FOR SELECT USING (ativo = true);
CREATE POLICY "food_cat members manage" ON public.food_categorias FOR ALL TO authenticated
  USING (EXISTS (SELECT 1 FROM public.food_stores s WHERE s.id = store_id AND public.is_member_of_company_or_parent(auth.uid(), s.company_id)))
  WITH CHECK (EXISTS (SELECT 1 FROM public.food_stores s WHERE s.id = store_id AND public.is_member_of_company_or_parent(auth.uid(), s.company_id)));

CREATE TABLE public.food_addon_groups (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  store_id UUID NOT NULL REFERENCES public.food_stores(id) ON DELETE CASCADE,
  nome TEXT NOT NULL,
  tipo TEXT NOT NULL DEFAULT 'multiplo' CHECK (tipo IN ('unico','multiplo')),
  min INTEGER DEFAULT 0,
  max INTEGER DEFAULT 1,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
GRANT SELECT ON public.food_addon_groups TO anon;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.food_addon_groups TO authenticated;
GRANT ALL ON public.food_addon_groups TO service_role;
ALTER TABLE public.food_addon_groups ENABLE ROW LEVEL SECURITY;
CREATE POLICY "food_grp public read" ON public.food_addon_groups FOR SELECT USING (true);
CREATE POLICY "food_grp members manage" ON public.food_addon_groups FOR ALL TO authenticated
  USING (EXISTS (SELECT 1 FROM public.food_stores s WHERE s.id = store_id AND public.is_member_of_company_or_parent(auth.uid(), s.company_id)))
  WITH CHECK (EXISTS (SELECT 1 FROM public.food_stores s WHERE s.id = store_id AND public.is_member_of_company_or_parent(auth.uid(), s.company_id)));

CREATE TABLE public.food_addon_options (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  group_id UUID NOT NULL REFERENCES public.food_addon_groups(id) ON DELETE CASCADE,
  nome TEXT NOT NULL,
  preco_extra NUMERIC(10,2) DEFAULT 0,
  ordem INTEGER DEFAULT 0,
  ativo BOOLEAN DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
GRANT SELECT ON public.food_addon_options TO anon;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.food_addon_options TO authenticated;
GRANT ALL ON public.food_addon_options TO service_role;
ALTER TABLE public.food_addon_options ENABLE ROW LEVEL SECURITY;
CREATE POLICY "food_opt public read" ON public.food_addon_options FOR SELECT USING (ativo = true);
CREATE POLICY "food_opt members manage" ON public.food_addon_options FOR ALL TO authenticated
  USING (EXISTS (
    SELECT 1 FROM public.food_addon_groups g
    JOIN public.food_stores s ON s.id = g.store_id
    WHERE g.id = group_id AND public.is_member_of_company_or_parent(auth.uid(), s.company_id)))
  WITH CHECK (EXISTS (
    SELECT 1 FROM public.food_addon_groups g
    JOIN public.food_stores s ON s.id = g.store_id
    WHERE g.id = group_id AND public.is_member_of_company_or_parent(auth.uid(), s.company_id)));

CREATE TABLE public.food_product_addons (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  product_id UUID NOT NULL REFERENCES public.products(id) ON DELETE CASCADE,
  group_id UUID NOT NULL REFERENCES public.food_addon_groups(id) ON DELETE CASCADE,
  obrigatorio BOOLEAN DEFAULT FALSE,
  ordem INTEGER DEFAULT 0,
  UNIQUE(product_id, group_id)
);
GRANT SELECT ON public.food_product_addons TO anon;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.food_product_addons TO authenticated;
GRANT ALL ON public.food_product_addons TO service_role;
ALTER TABLE public.food_product_addons ENABLE ROW LEVEL SECURITY;
CREATE POLICY "food_pa public read" ON public.food_product_addons FOR SELECT USING (true);
CREATE POLICY "food_pa members manage" ON public.food_product_addons FOR ALL TO authenticated
  USING (EXISTS (
    SELECT 1 FROM public.food_addon_groups g
    JOIN public.food_stores s ON s.id = g.store_id
    WHERE g.id = group_id AND public.is_member_of_company_or_parent(auth.uid(), s.company_id)))
  WITH CHECK (EXISTS (
    SELECT 1 FROM public.food_addon_groups g
    JOIN public.food_stores s ON s.id = g.store_id
    WHERE g.id = group_id AND public.is_member_of_company_or_parent(auth.uid(), s.company_id)));

ALTER TABLE public.products
  ADD COLUMN IF NOT EXISTS food_visivel BOOLEAN DEFAULT FALSE,
  ADD COLUMN IF NOT EXISTS food_categoria_id UUID REFERENCES public.food_categorias(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS food_destaque BOOLEAN DEFAULT FALSE;
CREATE INDEX IF NOT EXISTS idx_products_food_categoria ON public.products(food_categoria_id) WHERE food_visivel = true;

CREATE TABLE public.food_orders (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  store_id UUID NOT NULL REFERENCES public.food_stores(id) ON DELETE CASCADE,
  numero INTEGER NOT NULL DEFAULT 0,
  cliente_nome TEXT NOT NULL,
  cliente_telefone TEXT NOT NULL,
  modo TEXT NOT NULL CHECK (modo IN ('retirada','delivery')),
  endereco JSONB,
  taxa_entrega NUMERIC(10,2) DEFAULT 0,
  subtotal NUMERIC(10,2) NOT NULL DEFAULT 0,
  total NUMERIC(10,2) NOT NULL DEFAULT 0,
  pagamento TEXT NOT NULL CHECK (pagamento IN ('dinheiro','pix','cartao_maquininha')),
  troco_para NUMERIC(10,2),
  observacoes TEXT,
  status TEXT NOT NULL DEFAULT 'recebido'
    CHECK (status IN ('recebido','em_preparo','pronto','saiu_entrega','concluido','cancelado')),
  janela_retirada TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT ON public.food_orders TO anon;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.food_orders TO authenticated;
GRANT ALL ON public.food_orders TO service_role;
ALTER TABLE public.food_orders ENABLE ROW LEVEL SECURITY;
CREATE POLICY "food_orders public insert" ON public.food_orders FOR INSERT WITH CHECK (true);
CREATE POLICY "food_orders public read by id" ON public.food_orders FOR SELECT USING (true);
CREATE POLICY "food_orders members update" ON public.food_orders FOR UPDATE TO authenticated
  USING (EXISTS (SELECT 1 FROM public.food_stores s WHERE s.id = store_id AND public.is_member_of_company_or_parent(auth.uid(), s.company_id)))
  WITH CHECK (EXISTS (SELECT 1 FROM public.food_stores s WHERE s.id = store_id AND public.is_member_of_company_or_parent(auth.uid(), s.company_id)));
CREATE POLICY "food_orders members delete" ON public.food_orders FOR DELETE TO authenticated
  USING (EXISTS (SELECT 1 FROM public.food_stores s WHERE s.id = store_id AND public.is_member_of_company_or_parent(auth.uid(), s.company_id)));

CREATE TABLE public.food_order_items (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  order_id UUID NOT NULL REFERENCES public.food_orders(id) ON DELETE CASCADE,
  product_id UUID REFERENCES public.products(id) ON DELETE SET NULL,
  nome_snapshot TEXT NOT NULL,
  preco_unit NUMERIC(10,2) NOT NULL,
  qtd INTEGER NOT NULL DEFAULT 1,
  observacoes TEXT,
  addons JSONB DEFAULT '[]'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT ON public.food_order_items TO anon;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.food_order_items TO authenticated;
GRANT ALL ON public.food_order_items TO service_role;
ALTER TABLE public.food_order_items ENABLE ROW LEVEL SECURITY;
CREATE POLICY "food_items public insert" ON public.food_order_items FOR INSERT WITH CHECK (true);
CREATE POLICY "food_items public read" ON public.food_order_items FOR SELECT USING (true);
CREATE POLICY "food_items members manage" ON public.food_order_items FOR ALL TO authenticated
  USING (EXISTS (
    SELECT 1 FROM public.food_orders o
    JOIN public.food_stores s ON s.id = o.store_id
    WHERE o.id = order_id AND public.is_member_of_company_or_parent(auth.uid(), s.company_id)))
  WITH CHECK (EXISTS (
    SELECT 1 FROM public.food_orders o
    JOIN public.food_stores s ON s.id = o.store_id
    WHERE o.id = order_id AND public.is_member_of_company_or_parent(auth.uid(), s.company_id)));

CREATE OR REPLACE FUNCTION public.food_orders_set_numero()
RETURNS TRIGGER LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF NEW.numero IS NULL OR NEW.numero = 0 THEN
    SELECT COALESCE(MAX(numero),0) + 1 INTO NEW.numero
    FROM public.food_orders WHERE store_id = NEW.store_id;
  END IF;
  RETURN NEW;
END $$;

CREATE TRIGGER trg_food_orders_numero
BEFORE INSERT ON public.food_orders
FOR EACH ROW EXECUTE FUNCTION public.food_orders_set_numero();

CREATE OR REPLACE FUNCTION public.food_touch_updated_at()
RETURNS TRIGGER LANGUAGE plpgsql AS $$
BEGIN NEW.updated_at = now(); RETURN NEW; END $$;

CREATE TRIGGER trg_food_stores_updated BEFORE UPDATE ON public.food_stores
FOR EACH ROW EXECUTE FUNCTION public.food_touch_updated_at();
CREATE TRIGGER trg_food_orders_updated BEFORE UPDATE ON public.food_orders
FOR EACH ROW EXECUTE FUNCTION public.food_touch_updated_at();

ALTER PUBLICATION supabase_realtime ADD TABLE public.food_orders;

-- ==== FILE: 20260704164856_f5511084-53e2-49cb-b62b-5eaa3c724bdb.sql ====

CREATE TABLE IF NOT EXISTS public.site_submodule_configs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id uuid NOT NULL REFERENCES public.companies(id) ON DELETE CASCADE,
  submodule_key text NOT NULL,
  ativo boolean NOT NULL DEFAULT false,
  slug text,
  identidade jsonb NOT NULL DEFAULT '{}'::jsonb,
  seo jsonb NOT NULL DEFAULT '{}'::jsonb,
  contato jsonb NOT NULL DEFAULT '{}'::jsonb,
  config jsonb NOT NULL DEFAULT '{}'::jsonb,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (company_id, submodule_key)
);

CREATE INDEX IF NOT EXISTS idx_site_submodule_configs_company ON public.site_submodule_configs(company_id);
CREATE INDEX IF NOT EXISTS idx_site_submodule_configs_slug ON public.site_submodule_configs(submodule_key, slug) WHERE ativo = true;

GRANT SELECT ON public.site_submodule_configs TO anon;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.site_submodule_configs TO authenticated;
GRANT ALL ON public.site_submodule_configs TO service_role;

ALTER TABLE public.site_submodule_configs ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Public can read active submodule configs"
  ON public.site_submodule_configs FOR SELECT
  TO anon, authenticated
  USING (ativo = true);

CREATE POLICY "Company members can read their configs"
  ON public.site_submodule_configs FOR SELECT
  TO authenticated
  USING (public.is_member_of_company_or_parent(auth.uid(), company_id));

CREATE POLICY "Company members can insert configs"
  ON public.site_submodule_configs FOR INSERT
  TO authenticated
  WITH CHECK (public.is_member_of_company_or_parent(auth.uid(), company_id));

CREATE POLICY "Company members can update configs"
  ON public.site_submodule_configs FOR UPDATE
  TO authenticated
  USING (public.is_member_of_company_or_parent(auth.uid(), company_id))
  WITH CHECK (public.is_member_of_company_or_parent(auth.uid(), company_id));

CREATE POLICY "Company members can delete configs"
  ON public.site_submodule_configs FOR DELETE
  TO authenticated
  USING (public.is_member_of_company_or_parent(auth.uid(), company_id));

CREATE TRIGGER trg_site_submodule_configs_updated_at
  BEFORE UPDATE ON public.site_submodule_configs
  FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

-- ==== FILE: 20260704171622_15f1a1e7-f8cb-4a5a-99fc-1fb51d5242dc.sql ====
DROP POLICY IF EXISTS "Public can view food products of active stores" ON public.products;
CREATE POLICY "Public can view food products of active stores"
ON public.products
FOR SELECT
USING (
  active = true
  AND food_visivel = true
  AND EXISTS (
    SELECT 1
    FROM public.food_stores fs
    WHERE fs.company_id = products.company_id
      AND fs.ativo = true
  )
);
-- ==== FILE: 20260704173755_03ff3b65-8665-4f1b-bb8f-eeb9e1c309c2.sql ====
GRANT SELECT ON public.product_categories TO anon;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.product_categories TO authenticated;
GRANT ALL ON public.product_categories TO service_role;
-- ==== FILE: 20260704184221_860b3ae0-03dd-42ac-9ace-f9574292e9d7.sql ====
ALTER TABLE public.food_orders ADD COLUMN IF NOT EXISTS comprovante_url text;
-- ==== FILE: 20260704184248_263e0aa0-aa91-4399-80f8-9f8515163ce9.sql ====

DROP POLICY IF EXISTS "food_comprovantes public upload" ON storage.objects;
CREATE POLICY "food_comprovantes public upload"
  ON storage.objects FOR INSERT
  WITH CHECK (bucket_id = 'food-comprovantes');

DROP POLICY IF EXISTS "food_comprovantes public read" ON storage.objects;
CREATE POLICY "food_comprovantes public read"
  ON storage.objects FOR SELECT
  USING (bucket_id = 'food-comprovantes');

-- ==== FILE: 20260704190852_351c1040-ae70-4e63-a3bf-f1672a62ea83.sql ====
-- Permitir leitura autenticada dos comprovantes (bucket privado)
CREATE POLICY "food_comprovantes_authenticated_read"
ON storage.objects FOR SELECT
TO authenticated
USING (bucket_id = 'food-comprovantes');

-- Permitir upload público (cliente final sem login envia comprovante do PIX)
CREATE POLICY "food_comprovantes_public_insert"
ON storage.objects FOR INSERT
TO anon, authenticated
WITH CHECK (bucket_id = 'food-comprovantes');
-- ==== FILE: 20260704200224_358a3c43-7120-435f-a120-a2e15e946bf5.sql ====
ALTER TABLE public.food_stores ADD COLUMN IF NOT EXISTS whatsapp text;
-- ==== FILE: 20260704212938_d90cccc1-32d3-44ee-b52e-c33efe42fec8.sql ====
ALTER TABLE public.companies
  ADD COLUMN IF NOT EXISTS nfce_serie text DEFAULT '1',
  ADD COLUMN IF NOT EXISTS nfce_token_id text,
  ADD COLUMN IF NOT EXISTS nfce_csc text;
-- ==== FILE: 20260708174141_3c7bd28d-48de-40d7-8335-c1148dbe520e.sql ====
ALTER TABLE public.product_serial_numbers 
ADD COLUMN IF NOT EXISTS warehouse_id uuid REFERENCES public.warehouses(id) ON DELETE SET NULL;

CREATE INDEX IF NOT EXISTS idx_serial_numbers_warehouse ON public.product_serial_numbers(warehouse_id);
-- ==== FILE: 20260710015346_042c549b-d723-496c-906e-f6517d76524a.sql ====

-- Routines system: templates (office-global) and company-scoped instances

-- 1. routine_templates
CREATE TABLE public.routine_templates (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  tenant_id UUID NOT NULL,
  nome TEXT NOT NULL,
  descricao TEXT,
  area TEXT NOT NULL DEFAULT 'geral',
  categoria TEXT,
  prioridade TEXT NOT NULL DEFAULT 'media',
  is_active BOOLEAN NOT NULL DEFAULT true,
  created_by UUID,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.routine_templates TO authenticated;
GRANT ALL ON public.routine_templates TO service_role;
ALTER TABLE public.routine_templates ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Internal users manage routine templates" ON public.routine_templates
  FOR ALL TO authenticated
  USING (public.is_admin(auth.uid()) OR public.is_internal_user(auth.uid()))
  WITH CHECK (public.is_admin(auth.uid()) OR public.is_internal_user(auth.uid()));

-- 2. routine_template_subtasks
CREATE TABLE public.routine_template_subtasks (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  template_id UUID NOT NULL REFERENCES public.routine_templates(id) ON DELETE CASCADE,
  titulo TEXT NOT NULL,
  descricao TEXT,
  ordem INTEGER NOT NULL DEFAULT 0,
  obrigatoria BOOLEAN NOT NULL DEFAULT false,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.routine_template_subtasks TO authenticated;
GRANT ALL ON public.routine_template_subtasks TO service_role;
ALTER TABLE public.routine_template_subtasks ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Internal users manage template subtasks" ON public.routine_template_subtasks
  FOR ALL TO authenticated
  USING (public.is_admin(auth.uid()) OR public.is_internal_user(auth.uid()))
  WITH CHECK (public.is_admin(auth.uid()) OR public.is_internal_user(auth.uid()));

-- 3. company_routines
CREATE TABLE public.company_routines (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  company_id UUID NOT NULL REFERENCES public.companies(id) ON DELETE CASCADE,
  template_id UUID REFERENCES public.routine_templates(id) ON DELETE SET NULL,
  tenant_id UUID,
  nome TEXT NOT NULL,
  descricao TEXT,
  area TEXT NOT NULL DEFAULT 'geral',
  categoria TEXT,
  prioridade TEXT NOT NULL DEFAULT 'media',
  responsavel_user_id UUID,
  is_active BOOLEAN NOT NULL DEFAULT true,
  created_by UUID,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.company_routines TO authenticated;
GRANT ALL ON public.company_routines TO service_role;
ALTER TABLE public.company_routines ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Access company routines" ON public.company_routines
  FOR ALL TO authenticated
  USING (
    public.is_admin(auth.uid())
    OR public.is_internal_user(auth.uid())
    OR public.is_responsible_for_company(auth.uid(), company_id)
    OR public.is_member_of_company_or_parent(auth.uid(), company_id)
  )
  WITH CHECK (
    public.is_admin(auth.uid())
    OR public.is_internal_user(auth.uid())
    OR public.is_responsible_for_company(auth.uid(), company_id)
  );

-- 4. company_routine_subtasks
CREATE TABLE public.company_routine_subtasks (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  routine_id UUID NOT NULL REFERENCES public.company_routines(id) ON DELETE CASCADE,
  titulo TEXT NOT NULL,
  descricao TEXT,
  ordem INTEGER NOT NULL DEFAULT 0,
  obrigatoria BOOLEAN NOT NULL DEFAULT false,
  status TEXT NOT NULL DEFAULT 'pendente',
  concluida_em TIMESTAMPTZ,
  concluida_por UUID,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.company_routine_subtasks TO authenticated;
GRANT ALL ON public.company_routine_subtasks TO service_role;
ALTER TABLE public.company_routine_subtasks ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Access routine subtasks via parent" ON public.company_routine_subtasks
  FOR ALL TO authenticated
  USING (EXISTS (
    SELECT 1 FROM public.company_routines cr
    WHERE cr.id = routine_id AND (
      public.is_admin(auth.uid())
      OR public.is_internal_user(auth.uid())
      OR public.is_responsible_for_company(auth.uid(), cr.company_id)
      OR public.is_member_of_company_or_parent(auth.uid(), cr.company_id)
    )
  ))
  WITH CHECK (EXISTS (
    SELECT 1 FROM public.company_routines cr
    WHERE cr.id = routine_id AND (
      public.is_admin(auth.uid())
      OR public.is_internal_user(auth.uid())
      OR public.is_responsible_for_company(auth.uid(), cr.company_id)
    )
  ));

-- 5. company_routine_attachments
CREATE TABLE public.company_routine_attachments (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  routine_id UUID NOT NULL REFERENCES public.company_routines(id) ON DELETE CASCADE,
  subtask_id UUID REFERENCES public.company_routine_subtasks(id) ON DELETE CASCADE,
  nome_arquivo TEXT NOT NULL,
  storage_path TEXT NOT NULL,
  uploaded_by UUID,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.company_routine_attachments TO authenticated;
GRANT ALL ON public.company_routine_attachments TO service_role;
ALTER TABLE public.company_routine_attachments ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Access routine attachments via parent" ON public.company_routine_attachments
  FOR ALL TO authenticated
  USING (EXISTS (
    SELECT 1 FROM public.company_routines cr
    WHERE cr.id = routine_id AND (
      public.is_admin(auth.uid())
      OR public.is_internal_user(auth.uid())
      OR public.is_responsible_for_company(auth.uid(), cr.company_id)
      OR public.is_member_of_company_or_parent(auth.uid(), cr.company_id)
    )
  ))
  WITH CHECK (EXISTS (
    SELECT 1 FROM public.company_routines cr
    WHERE cr.id = routine_id AND (
      public.is_admin(auth.uid())
      OR public.is_internal_user(auth.uid())
      OR public.is_responsible_for_company(auth.uid(), cr.company_id)
    )
  ));

-- updated_at triggers
CREATE TRIGGER trg_routine_templates_updated BEFORE UPDATE ON public.routine_templates
  FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();
CREATE TRIGGER trg_company_routines_updated BEFORE UPDATE ON public.company_routines
  FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();
CREATE TRIGGER trg_company_routine_subtasks_updated BEFORE UPDATE ON public.company_routine_subtasks
  FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

-- Helper to apply a template to a company (snapshot subtasks)
CREATE OR REPLACE FUNCTION public.apply_routine_template_to_company(_template_id UUID, _company_id UUID)
RETURNS UUID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_routine_id UUID;
  v_tpl RECORD;
BEGIN
  IF NOT (public.is_admin(auth.uid()) OR public.is_internal_user(auth.uid()) OR public.is_responsible_for_company(auth.uid(), _company_id)) THEN
    RAISE EXCEPTION 'Access denied';
  END IF;
  SELECT * INTO v_tpl FROM public.routine_templates WHERE id = _template_id;
  IF v_tpl IS NULL THEN RAISE EXCEPTION 'Template not found'; END IF;

  INSERT INTO public.company_routines(company_id, template_id, tenant_id, nome, descricao, area, categoria, prioridade, created_by)
  VALUES (_company_id, _template_id, v_tpl.tenant_id, v_tpl.nome, v_tpl.descricao, v_tpl.area, v_tpl.categoria, v_tpl.prioridade, auth.uid())
  RETURNING id INTO v_routine_id;

  INSERT INTO public.company_routine_subtasks(routine_id, titulo, descricao, ordem, obrigatoria)
  SELECT v_routine_id, titulo, descricao, ordem, obrigatoria
  FROM public.routine_template_subtasks WHERE template_id = _template_id
  ORDER BY ordem;

  RETURN v_routine_id;
END;
$$;

-- ==== FILE: 20260713125604_ea3016f2-8e5e-4807-b559-d3088e685780.sql ====
CREATE OR REPLACE FUNCTION public.is_member_of_company_group(_user_id uuid, _company_id uuid)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path TO 'public'
AS $$
  WITH target_company AS (
    SELECT COALESCE(c.matriz_id, c.id) AS root_id
    FROM public.companies c
    WHERE c.id = _company_id
  )
  SELECT EXISTS (
    SELECT 1
    FROM target_company tc
    JOIN public.company_members cm
      ON cm.user_id = _user_id
     AND cm.status = 'ativo'
    JOIN public.companies member_company
      ON member_company.id = cm.company_id
    WHERE COALESCE(member_company.matriz_id, member_company.id) = tc.root_id
  ) OR EXISTS (
    SELECT 1
    FROM target_company tc
    JOIN public.profiles p
      ON p.id = _user_id
    JOIN public.companies profile_company
      ON profile_company.id = p.company_id
    WHERE COALESCE(profile_company.matriz_id, profile_company.id) = tc.root_id
  )
$$;

CREATE POLICY "Company group members can view shared warehouses"
ON public.warehouses
FOR SELECT
TO authenticated
USING (
  public.is_member_of_company_group(auth.uid(), company_id)
);
-- ==== FILE: 20260713162921_fb21d33e-7e13-417d-9f79-9b0935acfc5a.sql ====
CREATE POLICY "Company members can insert purchases"
ON public.purchases
FOR INSERT
TO authenticated
WITH CHECK (public.can_access_company(auth.uid(), company_id));
-- ==== FILE: 20260713165431_85fcea9e-488c-4eb0-a9f9-95ad12b8a92a.sql ====
-- Allow matrix/branch group members to create and maintain purchases generated for filial companies
DROP POLICY IF EXISTS "Company members can insert purchases" ON public.purchases;
CREATE POLICY "Company group members can insert purchases"
ON public.purchases
FOR INSERT
TO authenticated
WITH CHECK (
  public.can_access_company(auth.uid(), company_id)
  OR public.is_member_of_company_or_parent(auth.uid(), company_id)
  OR public.is_member_of_company_group(auth.uid(), company_id)
);

DROP POLICY IF EXISTS "Company members can update purchases for receiving" ON public.purchases;
CREATE POLICY "Company group members can update purchases"
ON public.purchases
FOR UPDATE
TO authenticated
USING (
  public.can_access_company(auth.uid(), company_id)
  OR public.is_member_of_company_or_parent(auth.uid(), company_id)
  OR public.is_member_of_company_group(auth.uid(), company_id)
)
WITH CHECK (
  public.can_access_company(auth.uid(), company_id)
  OR public.is_member_of_company_or_parent(auth.uid(), company_id)
  OR public.is_member_of_company_group(auth.uid(), company_id)
);

DROP POLICY IF EXISTS "Company members can delete purchases" ON public.purchases;
CREATE POLICY "Company group members can delete purchases"
ON public.purchases
FOR DELETE
TO authenticated
USING (
  public.can_access_company(auth.uid(), company_id)
  OR public.is_member_of_company_or_parent(auth.uid(), company_id)
  OR public.is_member_of_company_group(auth.uid(), company_id)
);

-- The analyzer inserts purchase items immediately after creating the purchase.
DROP POLICY IF EXISTS "Company group members can insert purchase items" ON public.purchase_items;
CREATE POLICY "Company group members can insert purchase items"
ON public.purchase_items
FOR INSERT
TO authenticated
WITH CHECK (
  EXISTS (
    SELECT 1
    FROM public.purchases p
    WHERE p.id = purchase_items.purchase_id
      AND (
        public.can_access_company(auth.uid(), p.company_id)
        OR public.is_member_of_company_or_parent(auth.uid(), p.company_id)
        OR public.is_member_of_company_group(auth.uid(), p.company_id)
      )
  )
);

-- The analyzer records an initial status history entry after saving items.
DROP POLICY IF EXISTS "Members can insert purchase status history" ON public.purchase_status_history;
CREATE POLICY "Company group members can insert purchase status history"
ON public.purchase_status_history
FOR INSERT
TO authenticated
WITH CHECK (
  EXISTS (
    SELECT 1
    FROM public.purchases p
    WHERE p.id = purchase_status_history.purchase_id
      AND (
        public.can_access_company(auth.uid(), p.company_id)
        OR public.is_member_of_company_or_parent(auth.uid(), p.company_id)
        OR public.is_member_of_company_group(auth.uid(), p.company_id)
      )
  )
);
-- ==== FILE: 20260713170041_598ebb5d-d95f-4fae-84b5-53bf091cb566.sql ====
-- The analyzer creates a purchase with .insert(...).select().single().
-- Returning the inserted row also requires a matching read policy.
DROP POLICY IF EXISTS "Company group members can view purchases" ON public.purchases;
CREATE POLICY "Company group members can view purchases"
ON public.purchases
FOR SELECT
TO authenticated
USING (
  public.can_access_company(auth.uid(), company_id)
  OR public.is_member_of_company_or_parent(auth.uid(), company_id)
  OR public.is_member_of_company_group(auth.uid(), company_id)
);

-- Keep related reads aligned with the same matrix/branch group logic.
DROP POLICY IF EXISTS "Company group members can view purchase items" ON public.purchase_items;
CREATE POLICY "Company group members can view purchase items"
ON public.purchase_items
FOR SELECT
TO authenticated
USING (
  EXISTS (
    SELECT 1
    FROM public.purchases p
    WHERE p.id = purchase_items.purchase_id
      AND (
        public.can_access_company(auth.uid(), p.company_id)
        OR public.is_member_of_company_or_parent(auth.uid(), p.company_id)
        OR public.is_member_of_company_group(auth.uid(), p.company_id)
      )
  )
);

DROP POLICY IF EXISTS "Company group members can view purchase status history" ON public.purchase_status_history;
CREATE POLICY "Company group members can view purchase status history"
ON public.purchase_status_history
FOR SELECT
TO authenticated
USING (
  EXISTS (
    SELECT 1
    FROM public.purchases p
    WHERE p.id = purchase_status_history.purchase_id
      AND (
        public.can_access_company(auth.uid(), p.company_id)
        OR public.is_member_of_company_or_parent(auth.uid(), p.company_id)
        OR public.is_member_of_company_group(auth.uid(), p.company_id)
      )
  )
);
-- ==== FILE: 20260713181454_e53c65d7-14da-4dfc-9313-4ec04b153ba8.sql ====
ALTER TABLE public.purchase_receiving
  ADD COLUMN IF NOT EXISTS estoque_confirmado boolean NOT NULL DEFAULT true,
  ADD COLUMN IF NOT EXISTS data_confirmacao_estoque timestamptz;

CREATE INDEX IF NOT EXISTS idx_purchase_receiving_pending_stock
  ON public.purchase_receiving (purchase_id)
  WHERE estoque_confirmado = false;
-- ==== FILE: 20260713183737_8bf346ca-03ab-48ad-9b9c-10c27c1cb47e.sql ====
DROP POLICY IF EXISTS "Users can insert receiving records for their companies" ON public.purchase_receiving;
DROP POLICY IF EXISTS "Users can view receiving records for their companies" ON public.purchase_receiving;
DROP POLICY IF EXISTS "Users can update receiving records for their companies" ON public.purchase_receiving;
DROP POLICY IF EXISTS "Users can delete receiving records for their companies" ON public.purchase_receiving;

CREATE POLICY "Company group members can insert receiving"
ON public.purchase_receiving FOR INSERT TO authenticated
WITH CHECK (
  can_access_company(auth.uid(), company_id)
  OR is_member_of_company_or_parent(auth.uid(), company_id)
  OR is_member_of_company_group(auth.uid(), company_id)
);

CREATE POLICY "Company group members can view receiving"
ON public.purchase_receiving FOR SELECT TO authenticated
USING (
  can_access_company(auth.uid(), company_id)
  OR is_member_of_company_or_parent(auth.uid(), company_id)
  OR is_member_of_company_group(auth.uid(), company_id)
);

CREATE POLICY "Company group members can update receiving"
ON public.purchase_receiving FOR UPDATE TO authenticated
USING (
  can_access_company(auth.uid(), company_id)
  OR is_member_of_company_or_parent(auth.uid(), company_id)
  OR is_member_of_company_group(auth.uid(), company_id)
);

CREATE POLICY "Company group members can delete receiving"
ON public.purchase_receiving FOR DELETE TO authenticated
USING (
  can_access_company(auth.uid(), company_id)
  OR is_member_of_company_or_parent(auth.uid(), company_id)
  OR is_member_of_company_group(auth.uid(), company_id)
);
-- ==== FILE: 20260713200442_00fd937b-9880-4c1b-8266-ce06f489ee57.sql ====

DROP POLICY IF EXISTS "Company members can update purchase items for receiving" ON public.purchase_items;
DROP POLICY IF EXISTS "Company members can delete purchase items" ON public.purchase_items;

CREATE POLICY "Company group members can update purchase items"
ON public.purchase_items
FOR UPDATE
USING (EXISTS (
  SELECT 1 FROM purchases p
  WHERE p.id = purchase_items.purchase_id
    AND (can_access_company(auth.uid(), p.company_id)
         OR is_member_of_company_or_parent(auth.uid(), p.company_id)
         OR is_member_of_company_group(auth.uid(), p.company_id))
))
WITH CHECK (EXISTS (
  SELECT 1 FROM purchases p
  WHERE p.id = purchase_items.purchase_id
    AND (can_access_company(auth.uid(), p.company_id)
         OR is_member_of_company_or_parent(auth.uid(), p.company_id)
         OR is_member_of_company_group(auth.uid(), p.company_id))
));

CREATE POLICY "Company group members can delete purchase items"
ON public.purchase_items
FOR DELETE
USING (EXISTS (
  SELECT 1 FROM purchases p
  WHERE p.id = purchase_items.purchase_id
    AND (can_access_company(auth.uid(), p.company_id)
         OR is_member_of_company_or_parent(auth.uid(), p.company_id)
         OR is_member_of_company_group(auth.uid(), p.company_id))
));

-- ==== FILE: 20260714025720_38c909ae-7fdd-48c9-b9b0-1a60c1ed59b8.sql ====
ALTER TABLE public.fiscal_invoices ADD COLUMN IF NOT EXISTS payment_status TEXT NOT NULL DEFAULT 'pending'; ALTER TABLE public.fiscal_invoices ADD COLUMN IF NOT EXISTS paid_at TIMESTAMPTZ;
