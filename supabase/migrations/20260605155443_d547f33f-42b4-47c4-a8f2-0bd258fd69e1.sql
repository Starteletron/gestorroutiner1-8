
CREATE TABLE public.demand_participants (
  id uuid NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  demand_id uuid NOT NULL REFERENCES public.company_demands(id) ON DELETE CASCADE,
  member_id uuid NOT NULL REFERENCES public.company_members(id) ON DELETE CASCADE,
  added_by uuid REFERENCES auth.users(id),
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (demand_id, member_id)
);
CREATE INDEX idx_demand_participants_demand ON public.demand_participants(demand_id);
CREATE INDEX idx_demand_participants_member ON public.demand_participants(member_id);

GRANT SELECT, INSERT, UPDATE, DELETE ON public.demand_participants TO authenticated;
GRANT ALL ON public.demand_participants TO service_role;

ALTER TABLE public.demand_participants ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Admins/internal manage participants"
  ON public.demand_participants FOR ALL
  TO authenticated
  USING (EXISTS (SELECT 1 FROM public.company_demands d WHERE d.id = demand_id AND (is_admin(auth.uid()) OR is_internal_user(auth.uid()) OR is_client_admin_of_company(auth.uid(), d.company_id))))
  WITH CHECK (EXISTS (SELECT 1 FROM public.company_demands d WHERE d.id = demand_id AND (is_admin(auth.uid()) OR is_internal_user(auth.uid()) OR is_client_admin_of_company(auth.uid(), d.company_id))));

CREATE POLICY "Participants can view their participation"
  ON public.demand_participants FOR SELECT
  TO authenticated
  USING (member_id IN (SELECT get_user_member_ids(auth.uid())));

-- Allow participants to view the demand
CREATE POLICY "Participants can view demands"
  ON public.company_demands FOR SELECT
  TO authenticated
  USING (EXISTS (
    SELECT 1 FROM public.demand_participants dp
    WHERE dp.demand_id = company_demands.id
      AND dp.member_id IN (SELECT get_user_member_ids(auth.uid()))
  ));

-- Allow participants to view and post comments
DROP POLICY IF EXISTS "Users can view comments on accessible demands" ON public.demand_comments;
CREATE POLICY "Users can view comments on accessible demands"
  ON public.demand_comments FOR SELECT
  TO authenticated
  USING (EXISTS (
    SELECT 1 FROM public.company_demands d
    WHERE d.id = demand_comments.demand_id
      AND (
        is_admin(auth.uid())
        OR is_internal_user(auth.uid())
        OR is_client_admin_of_company(auth.uid(), d.company_id)
        OR d.responsavel_id IN (SELECT get_user_member_ids(auth.uid()))
        OR EXISTS (
          SELECT 1 FROM public.demand_participants dp
          WHERE dp.demand_id = d.id
            AND dp.member_id IN (SELECT get_user_member_ids(auth.uid()))
        )
      )
  ));

DROP POLICY IF EXISTS "Authenticated users can insert comments" ON public.demand_comments;
CREATE POLICY "Authenticated users can insert comments"
  ON public.demand_comments FOR INSERT
  TO authenticated
  WITH CHECK (
    user_id = auth.uid()
    AND EXISTS (
      SELECT 1 FROM public.company_demands d
      WHERE d.id = demand_comments.demand_id
        AND (
          is_admin(auth.uid())
          OR is_internal_user(auth.uid())
          OR is_client_admin_of_company(auth.uid(), d.company_id)
          OR d.responsavel_id IN (SELECT get_user_member_ids(auth.uid()))
          OR EXISTS (
            SELECT 1 FROM public.demand_participants dp
            WHERE dp.demand_id = d.id
              AND dp.member_id IN (SELECT get_user_member_ids(auth.uid()))
          )
        )
    )
  );
