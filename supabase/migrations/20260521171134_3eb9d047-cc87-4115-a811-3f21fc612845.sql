DROP POLICY IF EXISTS "employees_cliente_hr_access" ON public.employees;

CREATE POLICY "employees_cliente_hr_access" 
ON public.employees 
FOR SELECT 
USING (
  EXISTS (
    SELECT 1 
    FROM company_members cm 
    WHERE cm.company_id = employees.company_id 
      AND cm.user_id = auth.uid() 
      AND cm.status = 'ativo' 
      AND (cm.role_cliente = ANY (ARRAY['cliente_admin', 'cliente_rh']) OR cm.funcao = 'financeiro')
  )
);