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
