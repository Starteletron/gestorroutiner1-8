-- Tabela de colaboradores das empresas clientes
CREATE TABLE public.employees (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  company_id UUID NOT NULL REFERENCES public.companies(id) ON DELETE CASCADE,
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