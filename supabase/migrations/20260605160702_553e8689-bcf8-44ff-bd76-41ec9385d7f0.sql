DROP POLICY IF EXISTS "Company members can view company demands" ON public.company_demands;
CREATE POLICY "Company members can view company demands"
ON public.company_demands
FOR SELECT
TO authenticated
USING (public.is_member_of_company_or_parent(auth.uid(), company_id));

DROP POLICY IF EXISTS "Company members can view demand comments" ON public.demand_comments;
CREATE POLICY "Company members can view demand comments"
ON public.demand_comments
FOR SELECT
TO authenticated
USING (
  EXISTS (
    SELECT 1
    FROM public.company_demands d
    WHERE d.id = demand_comments.demand_id
      AND public.is_member_of_company_or_parent(auth.uid(), d.company_id)
  )
);

DROP POLICY IF EXISTS "Company members can view demand participants" ON public.demand_participants;
CREATE POLICY "Company members can view demand participants"
ON public.demand_participants
FOR SELECT
TO authenticated
USING (
  EXISTS (
    SELECT 1
    FROM public.company_demands d
    WHERE d.id = demand_participants.demand_id
      AND public.is_member_of_company_or_parent(auth.uid(), d.company_id)
  )
);