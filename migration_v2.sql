-- Create data_source_type enum if it doesn't exist
DO $$ BEGIN
    CREATE TYPE public.data_source_type AS ENUM ('system', 'manual');
EXCEPTION
    WHEN duplicate_object THEN null;
END $$;

-- Drop and recreate tables with correct types if needed (simplified since they were just created)
DROP TABLE IF EXISTS public.termination_history;
DROP TABLE IF EXISTS public.termination_deductions;
DROP TABLE IF EXISTS public.termination_items;
DROP TABLE IF EXISTS public.labor_terminations;

-- Table for termination calculations
CREATE TABLE public.labor_terminations (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    company_id UUID REFERENCES public.companies(id) ON DELETE CASCADE NOT NULL,
    employee_id UUID REFERENCES public.employees(id) ON DELETE SET NULL,
    
    -- Employee data at the time of calculation (snapshots)
    employee_name TEXT NOT NULL,
    employee_cpf TEXT,
    employee_matricula TEXT,
    employee_cargo TEXT,
    employee_departamento TEXT,
    
    -- Contract details
    data_admissao DATE NOT NULL,
    data_desligamento DATE NOT NULL,
    tipo_contrato TEXT DEFAULT 'indeterminado',
    jornada_trabalho TEXT,
    tipo_rescisao public.termination_type NOT NULL,
    
    -- Financial fields
    salario_base DECIMAL(12,2) NOT NULL DEFAULT 0,
    possui_remuneracao_variavel BOOLEAN DEFAULT FALSE,
    media_variavel DECIMAL(12,2) DEFAULT 0,
    quantidade_dependentes INTEGER DEFAULT 0,
    
    -- Totals
    total_proventos DECIMAL(12,2) NOT NULL DEFAULT 0,
    total_descontos DECIMAL(12,2) NOT NULL DEFAULT 0,
    valor_liquido DECIMAL(12,2) NOT NULL DEFAULT 0,
    fgts_devido DECIMAL(12,2) DEFAULT 0,
    multa_fgts DECIMAL(12,2) DEFAULT 0,
    
    status public.termination_status DEFAULT 'rascunho',
    created_by UUID REFERENCES auth.users(id),
    created_at TIMESTAMP WITH TIME ZONE DEFAULT now(),
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT now()
);

-- Table for termination items (Verbas)
CREATE TABLE public.termination_items (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    termination_id UUID REFERENCES public.labor_terminations(id) ON DELETE CASCADE NOT NULL,
    tipo_verba TEXT NOT NULL,
    descricao TEXT NOT NULL,
    base_calculo DECIMAL(12,2) NOT NULL,
    quantidade TEXT, 
    percentual DECIMAL(10,2),
    valor DECIMAL(12,2) NOT NULL,
    memoria_calculo JSONB, 
    origem public.data_source_type DEFAULT 'system',
    motivo_alteracao TEXT,
    valor_original DECIMAL(12,2)
);

-- Table for termination deductions (Descontos)
CREATE TABLE public.termination_deductions (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    termination_id UUID REFERENCES public.labor_terminations(id) ON DELETE CASCADE NOT NULL,
    descricao TEXT NOT NULL,
    base_calculo DECIMAL(12,2),
    percentual DECIMAL(10,2),
    valor DECIMAL(12,2) NOT NULL,
    observacao TEXT
);

-- Table for termination history (Audit)
CREATE TABLE public.termination_history (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    termination_id UUID REFERENCES public.labor_terminations(id) ON DELETE CASCADE NOT NULL,
    user_id UUID REFERENCES auth.users(id),
    acao TEXT NOT NULL,
    campo TEXT,
    valor_anterior TEXT,
    valor_novo TEXT,
    motivo TEXT,
    data TIMESTAMP WITH TIME ZONE DEFAULT now()
);

-- Grants
GRANT SELECT, INSERT, UPDATE, DELETE ON public.labor_terminations TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.termination_items TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.termination_deductions TO authenticated;
GRANT SELECT, INSERT ON public.termination_history TO authenticated;

GRANT ALL ON public.labor_terminations TO service_role;
GRANT ALL ON public.termination_items TO service_role;
GRANT ALL ON public.termination_deductions TO service_role;
GRANT ALL ON public.termination_history TO service_role;

-- RLS
ALTER TABLE public.labor_terminations ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.termination_items ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.termination_deductions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.termination_history ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Users can access terminations from their companies"
ON public.labor_terminations
FOR ALL
TO authenticated
USING (company_id IN (SELECT id FROM public.companies));

CREATE POLICY "Users can access items of accessible terminations"
ON public.termination_items
FOR ALL
TO authenticated
USING (termination_id IN (SELECT id FROM public.labor_terminations));

CREATE POLICY "Users can access deductions of accessible terminations"
ON public.termination_deductions
FOR ALL
TO authenticated
USING (termination_id IN (SELECT id FROM public.labor_terminations));

CREATE POLICY "Users can access history of accessible terminations"
ON public.termination_history
FOR ALL
TO authenticated
USING (termination_id IN (SELECT id FROM public.labor_terminations));

