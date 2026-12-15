-- Add DELETE policy for user_access_logs - only admins can delete
CREATE POLICY "Admins can delete access logs"
ON public.user_access_logs
FOR DELETE
USING (public.is_admin(auth.uid()));