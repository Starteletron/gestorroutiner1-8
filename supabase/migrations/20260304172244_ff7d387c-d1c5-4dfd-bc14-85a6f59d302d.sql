CREATE POLICY "Client admins can view company expenses"
ON public.employee_expenses
FOR SELECT
TO authenticated
USING (
  is_client_admin_of_company(auth.uid(), company_id)
);