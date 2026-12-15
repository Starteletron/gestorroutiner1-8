-- Fix employee_advances RLS too
DROP POLICY IF EXISTS "Members can view own advances" ON public.employee_advances;

CREATE POLICY "Members can view own advances"
  ON public.employee_advances FOR SELECT
  USING (member_id IN (SELECT public.get_user_member_ids(auth.uid())));