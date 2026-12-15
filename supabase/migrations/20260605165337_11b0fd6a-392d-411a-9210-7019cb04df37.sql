-- Fix infinite recursion between company_demands and demand_participants policies
-- by introducing a SECURITY DEFINER helper that bypasses RLS for the lookup.

CREATE OR REPLACE FUNCTION public.is_demand_participant(_user_id uuid, _demand_id uuid)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.demand_participants dp
    WHERE dp.demand_id = _demand_id
      AND dp.member_id IN (SELECT public.get_user_member_ids(_user_id))
  );
$$;

GRANT EXECUTE ON FUNCTION public.is_demand_participant(uuid, uuid) TO authenticated;

-- Rewrite the "Participants can view demands" policy to use the helper (no recursion)
DROP POLICY IF EXISTS "Participants can view demands" ON public.company_demands;
CREATE POLICY "Participants can view demands"
  ON public.company_demands FOR SELECT
  TO authenticated
  USING (public.is_demand_participant(auth.uid(), id));
