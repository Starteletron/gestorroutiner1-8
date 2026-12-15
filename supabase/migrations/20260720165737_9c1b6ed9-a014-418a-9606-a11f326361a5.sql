-- Create sub-obligations table
CREATE TABLE IF NOT EXISTS public.obligation_subtasks (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    obligation_id UUID REFERENCES public.obligation_catalog(id) ON DELETE CASCADE,
    nome TEXT NOT NULL,
    descricao TEXT,
    ordem INTEGER DEFAULT 0,
    created_at TIMESTAMPTZ DEFAULT now(),
    updated_at TIMESTAMPTZ DEFAULT now()
);

-- Grant access
GRANT SELECT, INSERT, UPDATE, DELETE ON public.obligation_subtasks TO authenticated;
GRANT ALL ON public.obligation_subtasks TO service_role;

-- Enable RLS
ALTER TABLE public.obligation_subtasks ENABLE ROW LEVEL SECURITY;

-- Policy for authenticated users
CREATE POLICY "Enable all for authenticated users" ON public.obligation_subtasks
    FOR ALL TO authenticated USING (true);

-- Create table for tracking completion of subtasks per execution
CREATE TABLE IF NOT EXISTS public.fiscal_workflow_subtask_executions (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    workflow_execution_id UUID REFERENCES public.fiscal_workflow_executions(id) ON DELETE CASCADE,
    subtask_id UUID REFERENCES public.obligation_subtasks(id) ON DELETE CASCADE,
    concluido BOOLEAN DEFAULT false,
    concluido_em TIMESTAMPTZ,
    concluido_por UUID REFERENCES auth.users(id),
    created_at TIMESTAMPTZ DEFAULT now(),
    updated_at TIMESTAMPTZ DEFAULT now(),
    UNIQUE(workflow_execution_id, subtask_id)
);

-- Grant access
GRANT SELECT, INSERT, UPDATE, DELETE ON public.fiscal_workflow_subtask_executions TO authenticated;
GRANT ALL ON public.fiscal_workflow_subtask_executions TO service_role;

-- Enable RLS
ALTER TABLE public.fiscal_workflow_subtask_executions ENABLE ROW LEVEL SECURITY;

-- Policy for authenticated users
CREATE POLICY "Enable all for authenticated users subtask exec" ON public.fiscal_workflow_subtask_executions
    FOR ALL TO authenticated USING (true);

-- Populate with initial DIEF subtasks if DIEF exists
DO $$
DECLARE
    dief_id UUID;
BEGIN
    SELECT id INTO dief_id FROM public.obligation_catalog WHERE codigo = 'DIEF' LIMIT 1;
    IF dief_id IS NOT NULL THEN
        INSERT INTO public.obligation_subtasks (obligation_id, nome, ordem)
        VALUES 
            (dief_id, 'Dief Transmitida', 1),
            (dief_id, 'Anexo da Declaração', 2);
    END IF;
END $$;