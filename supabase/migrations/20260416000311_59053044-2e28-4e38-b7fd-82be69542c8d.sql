
-- Drop existing policies
DROP POLICY IF EXISTS "Users can view warehouses of their companies" ON public.warehouses;
DROP POLICY IF EXISTS "Users can insert warehouses for their companies" ON public.warehouses;
DROP POLICY IF EXISTS "Users can update warehouses of their companies" ON public.warehouses;
DROP POLICY IF EXISTS "Users can delete warehouses of their companies" ON public.warehouses;

-- Recreate with is_member_of_company_or_parent for branch inheritance
CREATE POLICY "Users can view warehouses"
ON public.warehouses FOR SELECT TO authenticated
USING (
  public.is_admin(auth.uid())
  OR public.is_internal_user(auth.uid())
  OR public.is_member_of_company_or_parent(auth.uid(), company_id)
);

CREATE POLICY "Users can insert warehouses"
ON public.warehouses FOR INSERT TO authenticated
WITH CHECK (
  public.is_admin(auth.uid())
  OR public.is_internal_user(auth.uid())
  OR public.is_member_of_company_or_parent(auth.uid(), company_id)
);

CREATE POLICY "Users can update warehouses"
ON public.warehouses FOR UPDATE TO authenticated
USING (
  public.is_admin(auth.uid())
  OR public.is_internal_user(auth.uid())
  OR public.is_member_of_company_or_parent(auth.uid(), company_id)
);

CREATE POLICY "Users can delete warehouses"
ON public.warehouses FOR DELETE TO authenticated
USING (
  public.is_admin(auth.uid())
  OR public.is_internal_user(auth.uid())
  OR public.is_member_of_company_or_parent(auth.uid(), company_id)
);
