-- Adiciona coluna 'required' à tabela de subobrigações se não existir
DO $$ 
BEGIN
    IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_name = 'obligation_subtasks' AND column_name = 'required') THEN
        ALTER TABLE public.obligation_subtasks ADD COLUMN required BOOLEAN DEFAULT true;
    END IF;
END $$;

-- Garante que o RLS está habilitado e existem permissões
GRANT SELECT, INSERT, UPDATE, DELETE ON public.obligation_subtasks TO authenticated;
GRANT ALL ON public.obligation_subtasks TO service_role;
