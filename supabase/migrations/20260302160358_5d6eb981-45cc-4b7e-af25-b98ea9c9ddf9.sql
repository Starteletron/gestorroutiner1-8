-- Create security definer function to get member IDs for a user
CREATE OR REPLACE FUNCTION public.get_user_member_ids(_user_id uuid)
RETURNS SETOF uuid
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT id FROM public.company_members
  WHERE user_id = _user_id AND status = 'ativo';
$$;

-- Drop old policies
DROP POLICY IF EXISTS "Members can view own expenses" ON public.employee_expenses;
DROP POLICY IF EXISTS "Members can create own expenses" ON public.employee_expenses;
DROP POLICY IF EXISTS "Members can update own pending expenses" ON public.employee_expenses;
DROP POLICY IF EXISTS "Members can delete own pending expenses" ON public.employee_expenses;

-- Recreate policies using security definer function
CREATE POLICY "Members can view own expenses"
  ON public.employee_expenses FOR SELECT
  USING (member_id IN (SELECT public.get_user_member_ids(auth.uid())));

CREATE POLICY "Members can create own expenses"
  ON public.employee_expenses FOR INSERT
  WITH CHECK (
    created_by = auth.uid()
    AND member_id IN (SELECT public.get_user_member_ids(auth.uid()))
  );

CREATE POLICY "Members can update own pending expenses"
  ON public.employee_expenses FOR UPDATE
  USING (created_by = auth.uid() AND status = 'pendente');

CREATE POLICY "Members can delete own pending expenses"
  ON public.employee_expenses FOR DELETE
  USING (created_by = auth.uid() AND status = 'pendente');