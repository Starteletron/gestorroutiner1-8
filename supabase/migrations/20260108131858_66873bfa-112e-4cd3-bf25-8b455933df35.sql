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