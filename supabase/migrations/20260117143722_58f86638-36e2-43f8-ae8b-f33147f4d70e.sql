-- Allow all authenticated users to read fiscal workflow substages (reference data)
CREATE POLICY "Usuários autenticados podem ver substages"
ON public.fiscal_workflow_substages
FOR SELECT
USING (auth.role() = 'authenticated');

-- Allow all authenticated users to read fiscal workflow stages (reference data)
CREATE POLICY "Usuários autenticados podem ver stages"
ON public.fiscal_workflow_stages
FOR SELECT
USING (auth.role() = 'authenticated');

-- Allow all authenticated users to read obligation catalog (reference data)
CREATE POLICY "Usuários autenticados podem ver catálogo de obrigações"
ON public.obligation_catalog
FOR SELECT
USING (auth.role() = 'authenticated');