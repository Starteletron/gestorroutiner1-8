-- Allow client users to view workflow executions for their companies
CREATE POLICY "Clientes podem ver execuções de suas empresas"
ON public.fiscal_workflow_executions
FOR SELECT
USING (
  public.is_company_member(auth.uid(), company_id)
);