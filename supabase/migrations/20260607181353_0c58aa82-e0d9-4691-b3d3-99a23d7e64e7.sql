
CREATE TABLE public.demand_internal_assignees (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  demand_id uuid NOT NULL REFERENCES public.company_demands(id) ON DELETE CASCADE,
  user_id uuid NOT NULL,
  added_by uuid,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE(demand_id, user_id)
);

CREATE INDEX idx_demand_internal_assignees_demand ON public.demand_internal_assignees(demand_id);
CREATE INDEX idx_demand_internal_assignees_user ON public.demand_internal_assignees(user_id);

GRANT SELECT, INSERT, UPDATE, DELETE ON public.demand_internal_assignees TO authenticated;
GRANT ALL ON public.demand_internal_assignees TO service_role;

ALTER TABLE public.demand_internal_assignees ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Internal/admin manage demand assignees" ON public.demand_internal_assignees
  FOR ALL TO authenticated
  USING (is_admin(auth.uid()) OR is_internal_user(auth.uid()))
  WITH CHECK (is_admin(auth.uid()) OR is_internal_user(auth.uid()));

CREATE POLICY "Assignee can view own assignment" ON public.demand_internal_assignees
  FOR SELECT TO authenticated
  USING (user_id = auth.uid());

-- Allow assignees in this table to view the demand and its comments
CREATE OR REPLACE FUNCTION public.is_demand_internal_assignee(_user_id uuid, _demand_id uuid)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.demand_internal_assignees
    WHERE demand_id = _demand_id AND user_id = _user_id
  );
$$;

CREATE POLICY "Internal co-assignees can view demand" ON public.company_demands
  FOR SELECT TO authenticated
  USING (is_demand_internal_assignee(auth.uid(), id));

-- Adjust the restrictive policy to also allow co-assignees
DROP POLICY IF EXISTS "Hide internal demands from clients" ON public.company_demands;
CREATE POLICY "Hide internal demands from clients" ON public.company_demands
  AS RESTRICTIVE FOR SELECT TO authenticated
  USING (
    responsavel_internal_id IS NULL
    OR is_admin(auth.uid())
    OR is_internal_user(auth.uid())
    OR responsavel_internal_id = auth.uid()
    OR is_demand_internal_assignee(auth.uid(), id)
  );

DROP POLICY IF EXISTS "Hide internal demand comments from clients" ON public.demand_comments;
CREATE POLICY "Hide internal demand comments from clients" ON public.demand_comments
  AS RESTRICTIVE FOR SELECT TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.company_demands d
      WHERE d.id = demand_comments.demand_id
        AND (
          d.responsavel_internal_id IS NULL
          OR is_admin(auth.uid())
          OR is_internal_user(auth.uid())
          OR d.responsavel_internal_id = auth.uid()
          OR is_demand_internal_assignee(auth.uid(), d.id)
        )
    )
  );
