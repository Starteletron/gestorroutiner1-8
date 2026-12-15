-- Allow internal tenant users (not just admins) to insert/update/delete expenses and receivables for their tenant
CREATE POLICY "Tenant internal users can insert accounting_expenses"
ON public.accounting_expenses
FOR INSERT TO authenticated
WITH CHECK (
  is_internal_user(auth.uid())
  AND tenant_id IS NOT NULL
  AND tenant_id = get_user_tenant_id(auth.uid())
);

CREATE POLICY "Tenant internal users can update accounting_expenses"
ON public.accounting_expenses
FOR UPDATE TO authenticated
USING (
  is_internal_user(auth.uid())
  AND tenant_id IS NOT NULL
  AND tenant_id = get_user_tenant_id(auth.uid())
)
WITH CHECK (
  is_internal_user(auth.uid())
  AND tenant_id IS NOT NULL
  AND tenant_id = get_user_tenant_id(auth.uid())
);

CREATE POLICY "Tenant internal users can delete accounting_expenses"
ON public.accounting_expenses
FOR DELETE TO authenticated
USING (
  is_internal_user(auth.uid())
  AND tenant_id IS NOT NULL
  AND tenant_id = get_user_tenant_id(auth.uid())
);