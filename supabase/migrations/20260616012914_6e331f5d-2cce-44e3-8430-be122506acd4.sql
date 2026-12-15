
CREATE TABLE IF NOT EXISTS public.accounting_expense_monthly_payments (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  expense_id UUID NOT NULL REFERENCES public.accounting_expenses(id) ON DELETE CASCADE,
  ano_mes TEXT NOT NULL,
  pago BOOLEAN NOT NULL DEFAULT true,
  data_pagamento DATE,
  tenant_id UUID REFERENCES public.tenants(id) ON DELETE CASCADE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (expense_id, ano_mes)
);

GRANT SELECT, INSERT, UPDATE, DELETE ON public.accounting_expense_monthly_payments TO authenticated;
GRANT ALL ON public.accounting_expense_monthly_payments TO service_role;

ALTER TABLE public.accounting_expense_monthly_payments ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Super admins can manage expense_monthly_payments"
  ON public.accounting_expense_monthly_payments FOR ALL
  USING (public.is_super_admin(auth.uid()));

CREATE POLICY "Tenant admins manage own expense_monthly_payments"
  ON public.accounting_expense_monthly_payments FOR ALL
  USING (
    public.is_admin(auth.uid())
    AND tenant_id IS NOT NULL
    AND tenant_id = public.get_user_tenant_id(auth.uid())
  );

CREATE POLICY "Tenant internal users view expense_monthly_payments"
  ON public.accounting_expense_monthly_payments FOR SELECT
  USING (
    public.is_internal_user(auth.uid())
    AND tenant_id IS NOT NULL
    AND tenant_id = public.get_user_tenant_id(auth.uid())
  );
