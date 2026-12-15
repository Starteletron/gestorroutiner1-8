DO $$ BEGIN
    CREATE TYPE public.termination_type AS ENUM (
        'dispensa_sem_justa_causa',
        'pedido_demissao',
        'dispensa_justa_causa',
        'termino_contrato_determinado',
        'termino_experiencia',
        'acordo',
        'rescisao_indireta',
        'falecimento',
        'outras'
    );
EXCEPTION
    WHEN duplicate_object THEN null;
END $$;

DO $$ BEGIN
    CREATE TYPE public.termination_status AS ENUM ('rascunho', 'calculado', 'finalizado', 'cancelado');
EXCEPTION
    WHEN duplicate_object THEN null;
END $$;

DO $$ BEGIN
    CREATE TYPE public.data_source_type AS ENUM ('system', 'manual');
EXCEPTION
    WHEN duplicate_object THEN null;
END $$;

CREATE TABLE IF NOT EXISTS public.labor_terminations (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    company_id UUID REFERENCES public.companies(id) ON DELETE CASCADE NOT NULL,
    employee_id UUID REFERENCES public.employees(id) ON DELETE SET NULL,
    employee_name TEXT NOT NULL,
    employee_cpf TEXT,
    employee_matricula TEXT,
    employee_cargo TEXT,
    employee_departamento TEXT,
    data_admissao DATE NOT NULL,
    data_desligamento DATE NOT NULL,
    tipo_contrato TEXT DEFAULT 'indeterminado',
    jornada_trabalho TEXT,
    tipo_rescisao public.termination_type NOT NULL,
    salario_base DECIMAL(12,2) NOT NULL DEFAULT 0,
    possui_remuneracao_variavel BOOLEAN DEFAULT FALSE,
    media_variavel DECIMAL(12,2) DEFAULT 0,
    quantidade_dependentes INTEGER DEFAULT 0,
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

CREATE TABLE IF NOT EXISTS public.termination_items (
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

CREATE TABLE IF NOT EXISTS public.termination_deductions (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    termination_id UUID REFERENCES public.labor_terminations(id) ON DELETE CASCADE NOT NULL,
    descricao TEXT NOT NULL,
    base_calculo DECIMAL(12,2),
    percentual DECIMAL(10,2),
    valor DECIMAL(12,2) NOT NULL,
    observacao TEXT
);

CREATE TABLE IF NOT EXISTS public.termination_history (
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

GRANT SELECT, INSERT, UPDATE, DELETE ON public.labor_terminations TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.termination_items TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.termination_deductions TO authenticated;
GRANT SELECT, INSERT ON public.termination_history TO authenticated;

GRANT ALL ON public.labor_terminations TO service_role;
GRANT ALL ON public.termination_items TO service_role;
GRANT ALL ON public.termination_deductions TO service_role;
GRANT ALL ON public.termination_history TO service_role;

ALTER TABLE public.labor_terminations ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.termination_items ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.termination_deductions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.termination_history ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Users can access terminations from their companies" ON public.labor_terminations;
CREATE POLICY "Users can access terminations from their companies"
ON public.labor_terminations FOR ALL TO authenticated
USING (company_id IN (SELECT id FROM public.companies));

DROP POLICY IF EXISTS "Users can access items of accessible terminations" ON public.termination_items;
CREATE POLICY "Users can access items of accessible terminations"
ON public.termination_items FOR ALL TO authenticated
USING (termination_id IN (SELECT id FROM public.labor_terminations));

DROP POLICY IF EXISTS "Users can access deductions of accessible terminations" ON public.termination_deductions;
CREATE POLICY "Users can access deductions of accessible terminations"
ON public.termination_deductions FOR ALL TO authenticated
USING (termination_id IN (SELECT id FROM public.labor_terminations));

DROP POLICY IF EXISTS "Users can access history of accessible terminations" ON public.termination_history;
CREATE POLICY "Users can access history of accessible terminations"
ON public.termination_history FOR ALL TO authenticated
USING (termination_id IN (SELECT id FROM public.labor_terminations));