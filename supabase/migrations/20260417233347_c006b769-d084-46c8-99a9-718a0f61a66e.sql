-- Allow admins and internal users to view all user_departments rows
DROP POLICY IF EXISTS "Users can view own departments" ON public.user_departments;

CREATE POLICY "View user departments"
ON public.user_departments
FOR SELECT
USING (
  user_id = auth.uid()
  OR public.is_admin(auth.uid())
  OR public.is_super_admin(auth.uid())
  OR public.is_internal_user(auth.uid())
);