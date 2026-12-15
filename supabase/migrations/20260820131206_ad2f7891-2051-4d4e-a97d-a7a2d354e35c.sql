-- Cleanup failed tables if they exist
DROP TABLE IF EXISTS public.termination_history CASCADE;
DROP TABLE IF EXISTS public.termination_deductions CASCADE;
DROP TABLE IF EXISTS public.termination_items CASCADE;
DROP TABLE IF EXISTS public.labor_terminations CASCADE;

-- Create labor terminations table
CREATE TABLE public.labor_terminations (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    company_id UUID NOT NULL REFERENCES public.companies(id) ON DELETE CASCADE,
    employee_name TEXT NOT NULL,
    employee_cpf TEXT,
    data_admissao DATE NOT NULL,
    data_desligamento DATE NOT NULL,
    tipo_rescisao TEXT NOT NULL,
    salario_base DECIMAL(12,2) NOT NULL DEFAULT 0,
    media_variavel DECIMAL(12,2) DEFAULT 0,
    dependentes INTEGER DEFAULT 0,
    aviso_previo TEXT NOT NULL,
    valor_proventos DECIMAL(12,2) DEFAULT 0,
    valor_descontos DECIMAL(12,2) DEFAULT 0,
    valor_liquido DECIMAL(12,2) DEFAULT 0,
    status TEXT NOT NULL DEFAULT 'rascunho',
    configuracao JSONB DEFAULT '{}'::jsonb,
    created_at TIMESTAMPTZ DEFAULT now(),
    updated_at TIMESTAMPTZ DEFAULT now()
);

-- Create termination items (verbas) table
CREATE TABLE public.labor_termination_items (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    termination_id UUID NOT NULL REFERENCES public.labor_terminations(id) ON DELETE CASCADE,
    tipo TEXT NOT NULL,
    descricao TEXT NOT NULL,
    base DECIMAL(12,2) NOT NULL,
    quantidade TEXT,
    valor DECIMAL(12,2) NOT NULL,
    memoria JSONB DEFAULT '[]'::jsonb,
    created_at TIMESTAMPTZ DEFAULT now()
);

-- Create termination deductions table
CREATE TABLE public.labor_termination_deductions (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    termination_id UUID NOT NULL REFERENCES public.labor_terminations(id) ON DELETE CASCADE,
    descricao TEXT NOT NULL,
    base DECIMAL(12,2) NOT NULL,
    percentual DECIMAL(5,2),
    valor DECIMAL(12,2) NOT NULL,
    created_at TIMESTAMPTZ DEFAULT now()
);

-- Enable RLS
ALTER TABLE public.labor_terminations ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.labor_termination_items ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.labor_termination_deductions ENABLE ROW LEVEL SECURITY;

-- Grants
GRANT SELECT, INSERT, UPDATE, DELETE ON public.labor_terminations TO authenticated;
GRANT ALL ON public.labor_terminations TO service_role;

GRANT SELECT, INSERT, UPDATE, DELETE ON public.labor_termination_items TO authenticated;
GRANT ALL ON public.labor_termination_items TO service_role;

GRANT SELECT, INSERT, UPDATE, DELETE ON public.labor_termination_deductions TO authenticated;
GRANT ALL ON public.labor_termination_deductions TO service_role;

-- Policies for labor_terminations using company_members
CREATE POLICY "Users can manage terminations of their companies" 
ON public.labor_terminations 
FOR ALL 
TO authenticated 
USING (
    company_id IN (
        SELECT company_id FROM public.company_members WHERE user_id = auth.uid()
    )
);

-- Policies for labor_termination_items
CREATE POLICY "Users can manage items of their terminations" 
ON public.labor_termination_items 
FOR ALL 
TO authenticated 
USING (
    termination_id IN (
        SELECT id FROM public.labor_terminations 
        WHERE company_id IN (
            SELECT company_id FROM public.company_members WHERE user_id = auth.uid()
        )
    )
);

-- Policies for labor_termination_deductions
CREATE POLICY "Users can manage deductions of their terminations" 
ON public.labor_termination_deductions 
FOR ALL 
TO authenticated 
USING (
    termination_id IN (
        SELECT id FROM public.labor_terminations 
        WHERE company_id IN (
            SELECT company_id FROM public.company_members WHERE user_id = auth.uid()
        )
    )
);
