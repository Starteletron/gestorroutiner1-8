DROP POLICY IF EXISTS "Authenticated users can insert comments" ON public.demand_comments;

CREATE POLICY "Authenticated users can insert comments"
ON public.demand_comments
FOR INSERT
TO authenticated
WITH CHECK (
  user_id = auth.uid()
  AND EXISTS (
    SELECT 1
    FROM public.company_demands d
    WHERE d.id = demand_comments.demand_id
      AND (
        is_admin(auth.uid())
        OR is_internal_user(auth.uid())
        OR d.responsavel_internal_id = auth.uid()
        OR is_demand_internal_assignee(auth.uid(), d.id)
        OR is_client_admin_of_company(auth.uid(), d.company_id)
        OR d.responsavel_id IN (SELECT get_user_member_ids(auth.uid()))
        OR EXISTS (
          SELECT 1
          FROM public.demand_participants dp
          WHERE dp.demand_id = d.id
            AND dp.member_id IN (SELECT get_user_member_ids(auth.uid()))
        )
        OR (
          d.responsavel_internal_id IS NULL
          AND is_member_of_company_or_parent(auth.uid(), d.company_id)
        )
      )
  )
);