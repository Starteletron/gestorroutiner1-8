-- Ampliar labor_terminations com blocos JSONB e controle de status
ALTER TABLE public.labor_terminations 
ADD COLUMN IF NOT EXISTS employee_id UUID REFERENCES public.employees(id),
ADD COLUMN IF NOT EXISTS status TEXT DEFAULT 'rascunho',
ADD COLUMN IF NOT EXISTS finalized_at TIMESTAMPTZ,
ADD COLUMN IF NOT EXISTS created_by UUID REFERENCES auth.users(id),
ADD COLUMN IF NOT EXISTS empregador JSONB DEFAULT '{}',
ADD COLUMN IF NOT EXISTS trabalhador JSONB DEFAULT '{}',
ADD COLUMN IF NOT EXISTS contrato JSONB DEFAULT '{}',
ADD COLUMN IF NOT EXISTS parametros JSONB DEFAULT '{}',
ADD COLUMN IF NOT EXISTS resultado JSONB DEFAULT '{}';

-- Atualizar constraints de status
DO $$ 
BEGIN 
    ALTER TABLE public.labor_terminations DROP CONSTRAINT IF EXISTS labor_terminations_status_check;
    ALTER TABLE public.labor_terminations ADD CONSTRAINT labor_terminations_status_check 
    CHECK (status IN ('rascunho', 'em_conferencia', 'calculada', 'finalizada', 'cancelada'));
EXCEPTION 
    WHEN OTHERS THEN NULL;
END $$;

-- Ampliar labor_termination_items com código e ordem
ALTER TABLE public.labor_termination_items 
ADD COLUMN IF NOT EXISTS codigo TEXT,
ADD COLUMN IF NOT EXISTS ordem INTEGER DEFAULT 0;

-- Criar tabela para deduções detalhadas
CREATE TABLE IF NOT EXISTS public.labor_termination_deductions (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    termination_id UUID REFERENCES public.labor_terminations(id) ON DELETE CASCADE,
    codigo TEXT,
    descricao TEXT NOT NULL,
    base NUMERIC(15,2) DEFAULT 0,
    percentual NUMERIC(5,2) DEFAULT 0,
    valor NUMERIC(15,2) DEFAULT 0,
    created_at TIMESTAMPTZ DEFAULT now()
);

-- Garantir GRANTs para deduções
GRANT SELECT, INSERT, UPDATE, DELETE ON public.labor_termination_deductions TO authenticated;
GRANT ALL ON public.labor_termination_deductions TO service_role;

-- Criar tabela de histórico de alterações
CREATE TABLE IF NOT EXISTS public.labor_termination_history (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    termination_id UUID REFERENCES public.labor_terminations(id) ON DELETE CASCADE,
    user_id UUID REFERENCES auth.users(id),
    campo TEXT NOT NULL,
    valor_anterior TEXT,
    valor_novo TEXT,
    motivo TEXT,
    created_at TIMESTAMPTZ DEFAULT now()
);

-- Garantir GRANTs para histórico
GRANT SELECT, INSERT ON public.labor_termination_history TO authenticated;
GRANT ALL ON public.labor_termination_history TO service_role;

-- Habilitar RLS
ALTER TABLE public.labor_termination_deductions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.labor_termination_history ENABLE ROW LEVEL SECURITY;

-- Políticas de RLS
DO $$ 
BEGIN
    IF NOT EXISTS (SELECT 1 FROM pg_policy WHERE polname = 'Users can view deductions of accessible terminations') THEN
        CREATE POLICY "Users can view deductions of accessible terminations" 
        ON public.labor_termination_deductions FOR SELECT TO authenticated
        USING (EXISTS (SELECT 1 FROM labor_terminations WHERE id = termination_id));
    END IF;

    IF NOT EXISTS (SELECT 1 FROM pg_policy WHERE polname = 'Users can insert deductions of accessible terminations') THEN
        CREATE POLICY "Users can insert deductions of accessible terminations" 
        ON public.labor_termination_deductions FOR INSERT TO authenticated
        WITH CHECK (EXISTS (SELECT 1 FROM labor_terminations WHERE id = termination_id));
    END IF;

    IF NOT EXISTS (SELECT 1 FROM pg_policy WHERE polname = 'Users can update deductions of accessible terminations') THEN
        CREATE POLICY "Users can update deductions of accessible terminations" 
        ON public.labor_termination_deductions FOR UPDATE TO authenticated
        USING (EXISTS (SELECT 1 FROM labor_terminations WHERE id = termination_id));
    END IF;

    IF NOT EXISTS (SELECT 1 FROM pg_policy WHERE polname = 'Users can delete deductions of accessible terminations') THEN
        CREATE POLICY "Users can delete deductions of accessible terminations" 
        ON public.labor_termination_deductions FOR DELETE TO authenticated
        USING (EXISTS (SELECT 1 FROM labor_terminations WHERE id = termination_id));
    END IF;

    IF NOT EXISTS (SELECT 1 FROM pg_policy WHERE polname = 'Users can view history of accessible terminations') THEN
        CREATE POLICY "Users can view history of accessible terminations" 
        ON public.labor_termination_history FOR SELECT TO authenticated
        USING (EXISTS (SELECT 1 FROM labor_terminations WHERE id = termination_id));
    END IF;

    IF NOT EXISTS (SELECT 1 FROM pg_policy WHERE polname = 'Users can insert history of accessible terminations') THEN
        CREATE POLICY "Users can insert history of accessible terminations" 
        ON public.labor_termination_history FOR INSERT TO authenticated
        WITH CHECK (EXISTS (SELECT 1 FROM labor_terminations WHERE id = termination_id));
    END IF;
EXCEPTION 
    WHEN OTHERS THEN NULL;
END $$;
