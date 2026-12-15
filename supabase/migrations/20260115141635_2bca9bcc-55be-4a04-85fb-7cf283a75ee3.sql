-- Permitir que clientes vejam processos da sua própria empresa
CREATE POLICY "Clientes podem ver processos da sua empresa"
ON public.company_processes
FOR SELECT
USING (
  company_id IN (
    SELECT cm.company_id 
    FROM company_members cm 
    WHERE cm.user_id = auth.uid()
  )
);

-- Também adicionar política para process_steps para clientes verem as etapas
CREATE POLICY "Clientes podem ver etapas de processos da sua empresa"
ON public.process_steps
FOR SELECT
USING (
  process_id IN (
    SELECT cp.id 
    FROM company_processes cp
    JOIN company_members cm ON cm.company_id = cp.company_id
    WHERE cm.user_id = auth.uid()
  )
);