-- company_fixed_expenses: allow company members (clients) to manage their own company's fixed expenses
DROP POLICY IF EXISTS fixed_expenses_insert ON public.company_fixed_expenses;
DROP POLICY IF EXISTS fixed_expenses_update ON public.company_fixed_expenses;
DROP POLICY IF EXISTS fixed_expenses_delete ON public.company_fixed_expenses;

CREATE POLICY fixed_expenses_insert ON public.company_fixed_expenses
FOR INSERT TO authenticated
WITH CHECK (public.can_access_company(auth.uid(), company_id));

CREATE POLICY fixed_expenses_update ON public.company_fixed_expenses
FOR UPDATE TO authenticated
USING (public.can_access_company(auth.uid(), company_id))
WITH CHECK (public.can_access_company(auth.uid(), company_id));

CREATE POLICY fixed_expenses_delete ON public.company_fixed_expenses
FOR DELETE TO authenticated
USING (public.can_access_company(auth.uid(), company_id));

-- company_fixed_expense_values
DROP POLICY IF EXISTS fixed_expense_values_insert ON public.company_fixed_expense_values;
DROP POLICY IF EXISTS fixed_expense_values_update ON public.company_fixed_expense_values;
DROP POLICY IF EXISTS fixed_expense_values_delete ON public.company_fixed_expense_values;

CREATE POLICY fixed_expense_values_insert ON public.company_fixed_expense_values
FOR INSERT TO authenticated
WITH CHECK (EXISTS (
  SELECT 1 FROM public.company_fixed_expenses fe
  WHERE fe.id = fixed_expense_id AND public.can_access_company(auth.uid(), fe.company_id)
));

CREATE POLICY fixed_expense_values_update ON public.company_fixed_expense_values
FOR UPDATE TO authenticated
USING (EXISTS (
  SELECT 1 FROM public.company_fixed_expenses fe
  WHERE fe.id = company_fixed_expense_values.fixed_expense_id AND public.can_access_company(auth.uid(), fe.company_id)
))
WITH CHECK (EXISTS (
  SELECT 1 FROM public.company_fixed_expenses fe
  WHERE fe.id = fixed_expense_id AND public.can_access_company(auth.uid(), fe.company_id)
));

CREATE POLICY fixed_expense_values_delete ON public.company_fixed_expense_values
FOR DELETE TO authenticated
USING (EXISTS (
  SELECT 1 FROM public.company_fixed_expenses fe
  WHERE fe.id = company_fixed_expense_values.fixed_expense_id AND public.can_access_company(auth.uid(), fe.company_id)
));

GRANT SELECT, INSERT, UPDATE, DELETE ON public.company_fixed_expenses TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.company_fixed_expense_values TO authenticated;
GRANT ALL ON public.company_fixed_expenses TO service_role;
GRANT ALL ON public.company_fixed_expense_values TO service_role;