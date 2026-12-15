-- 1) Missing Data-API grants on demand_comments
GRANT SELECT, INSERT, UPDATE, DELETE ON public.demand_comments TO authenticated;
GRANT ALL ON public.demand_comments TO service_role;

-- Same for participants (likely missing too)
GRANT SELECT, INSERT, UPDATE, DELETE ON public.demand_participants TO authenticated;
GRANT ALL ON public.demand_participants TO service_role;

-- 2) Hide internal demands from client users
DROP POLICY IF EXISTS "Company members can view company demands" ON public.company_demands;
CREATE POLICY "Company members can view company demands" ON public.company_demands
FOR SELECT TO authenticated
USING (
  is_admin(auth.uid())
  OR is_internal_user(auth.uid())
  OR (
    (
      is_client_admin_of_company(auth.uid(), company_id)
      OR is_member_of_company_or_parent(auth.uid(), company_id)
    )
    AND responsavel_internal_id IS NULL
  )
);

-- 3) Mirror same scope on demand_comments
DROP POLICY IF EXISTS "Company members can view demand comments" ON public.demand_comments;
CREATE POLICY "Company members can view demand comments" ON public.demand_comments
FOR SELECT TO authenticated
USING (
  EXISTS (
    SELECT 1 FROM public.company_demands d
    WHERE d.id = demand_comments.demand_id
      AND (
        is_admin(auth.uid())
        OR is_internal_user(auth.uid())
        OR (
          (
            is_client_admin_of_company(auth.uid(), d.company_id)
            OR is_member_of_company_or_parent(auth.uid(), d.company_id)
          )
          AND d.responsavel_internal_id IS NULL
        )
      )
  )
);