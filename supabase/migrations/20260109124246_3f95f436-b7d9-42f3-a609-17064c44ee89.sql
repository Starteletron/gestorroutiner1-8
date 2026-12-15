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