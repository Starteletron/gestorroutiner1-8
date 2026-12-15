CREATE POLICY "Financeiro and RH can view company employee expenses"
ON public.employee_expenses
FOR SELECT
TO authenticated
USING (public.can_access_employee_pii(auth.uid(), company_id));

CREATE POLICY "Financeiro and RH can view employee bonuses"
ON public.employee_bonuses
FOR SELECT
TO authenticated
USING (public.can_access_employee_pii(auth.uid(), company_id));