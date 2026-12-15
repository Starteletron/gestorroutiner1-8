-- Add restrictive policy so client-side users never see internal accounting demands
CREATE POLICY "Hide internal demands from clients"
ON public.company_demands
AS RESTRICTIVE
FOR SELECT
TO authenticated
USING (
  responsavel_internal_id IS NULL
  OR is_admin(auth.uid())
  OR is_internal_user(auth.uid())
  OR responsavel_internal_id = auth.uid()
);

-- Same for demand_comments
CREATE POLICY "Hide internal demand comments from clients"
ON public.demand_comments
AS RESTRICTIVE
FOR SELECT
TO authenticated
USING (
  is_admin(auth.uid())
  OR is_internal_user(auth.uid())
  OR EXISTS (
    SELECT 1 FROM public.company_demands d
    WHERE d.id = demand_comments.demand_id
      AND (d.responsavel_internal_id IS NULL OR d.responsavel_internal_id = auth.uid())
  )
);