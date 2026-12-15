-- Drop existing policies
DROP POLICY IF EXISTS "Users can read stock location options of their company" ON public.stock_location_options;
DROP POLICY IF EXISTS "Users can insert stock location options" ON public.stock_location_options;
DROP POLICY IF EXISTS "Users can delete stock location options" ON public.stock_location_options;

-- Recreate with is_member_of_company_or_parent for external users + existing internal/admin checks
CREATE POLICY "Users can read stock location options"
ON public.stock_location_options FOR SELECT
TO authenticated
USING (
  public.is_admin(auth.uid())
  OR public.is_internal_user(auth.uid())
  OR public.is_member_of_company_or_parent(auth.uid(), company_id)
);

CREATE POLICY "Users can insert stock location options"
ON public.stock_location_options FOR INSERT
TO authenticated
WITH CHECK (
  public.is_admin(auth.uid())
  OR public.is_internal_user(auth.uid())
  OR public.is_member_of_company_or_parent(auth.uid(), company_id)
);

CREATE POLICY "Users can delete stock location options"
ON public.stock_location_options FOR DELETE
TO authenticated
USING (
  public.is_admin(auth.uid())
  OR public.is_internal_user(auth.uid())
  OR public.is_member_of_company_or_parent(auth.uid(), company_id)
);