-- Add INSERT policy for accounting_income
CREATE POLICY "Tenant internal users can insert accounting_income"
ON public.accounting_income
FOR INSERT
WITH CHECK (
  is_internal_user(auth.uid()) AND 
  (tenant_id IS NOT NULL) AND 
  (tenant_id = get_user_tenant_id(auth.uid()))
);

-- Add UPDATE policy for accounting_income
CREATE POLICY "Tenant internal users can update accounting_income"
ON public.accounting_income
FOR UPDATE
USING (
  is_internal_user(auth.uid()) AND 
  (tenant_id IS NOT NULL) AND 
  (tenant_id = get_user_tenant_id(auth.uid()))
)
WITH CHECK (
  is_internal_user(auth.uid()) AND 
  (tenant_id IS NOT NULL) AND 
  (tenant_id = get_user_tenant_id(auth.uid()))
);

-- Add DELETE policy for accounting_income
CREATE POLICY "Tenant internal users can delete accounting_income"
ON public.accounting_income
FOR DELETE
USING (
  is_internal_user(auth.uid()) AND 
  (tenant_id IS NOT NULL) AND 
  (tenant_id = get_user_tenant_id(auth.uid()))
);

-- Add INSERT policy for accounting_receivables
CREATE POLICY "Tenant internal users can insert accounting_receivables"
ON public.accounting_receivables
FOR INSERT
WITH CHECK (
  is_internal_user(auth.uid()) AND 
  (tenant_id IS NOT NULL) AND 
  (tenant_id = get_user_tenant_id(auth.uid()))
);

-- Add UPDATE policy for accounting_receivables
CREATE POLICY "Tenant internal users can update accounting_receivables"
ON public.accounting_receivables
FOR UPDATE
USING (
  is_internal_user(auth.uid()) AND 
  (tenant_id IS NOT NULL) AND 
  (tenant_id = get_user_tenant_id(auth.uid()))
)
WITH CHECK (
  is_internal_user(auth.uid()) AND 
  (tenant_id IS NOT NULL) AND 
  (tenant_id = get_user_tenant_id(auth.uid()))
);

-- Add DELETE policy for accounting_receivables
CREATE POLICY "Tenant internal users can delete accounting_receivables"
ON public.accounting_receivables
FOR DELETE
USING (
  is_internal_user(auth.uid()) AND 
  (tenant_id IS NOT NULL) AND 
  (tenant_id = get_user_tenant_id(auth.uid()))
);