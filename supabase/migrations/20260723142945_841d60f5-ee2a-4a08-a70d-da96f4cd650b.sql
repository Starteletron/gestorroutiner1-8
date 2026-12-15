-- Unified policy for warehouse_expeditions using correct super_admin role
DROP POLICY IF EXISTS "Manage warehouse expeditions" ON public.warehouse_expeditions;
CREATE POLICY "Manage warehouse expeditions"
ON public.warehouse_expeditions
FOR ALL
TO authenticated
USING (
  public.has_role(auth.uid(), 'super_admin') OR 
  public.is_member_of_company_or_parent(auth.uid(), company_id)
)
WITH CHECK (
  public.has_role(auth.uid(), 'super_admin') OR 
  public.is_member_of_company_or_parent(auth.uid(), company_id)
);

-- Item policies
DROP POLICY IF EXISTS "Manage warehouse expedition items" ON public.warehouse_expedition_items;
CREATE POLICY "Manage warehouse expedition items"
ON public.warehouse_expedition_items
FOR ALL
TO authenticated
USING (
  EXISTS (
    SELECT 1 FROM public.warehouse_expeditions e
    WHERE e.id = warehouse_expedition_items.expedition_id
    AND (public.has_role(auth.uid(), 'super_admin') OR public.is_member_of_company_or_parent(auth.uid(), e.company_id))
  )
)
WITH CHECK (
  EXISTS (
    SELECT 1 FROM public.warehouse_expeditions e
    WHERE e.id = warehouse_expedition_items.expedition_id
    AND (public.has_role(auth.uid(), 'super_admin') OR public.is_member_of_company_or_parent(auth.uid(), e.company_id))
  )
);

-- Unlinked item policies
DROP POLICY IF EXISTS "Manage warehouse expedition unlinked items" ON public.warehouse_expedition_unlinked_items;
CREATE POLICY "Manage warehouse expedition unlinked items"
ON public.warehouse_expedition_unlinked_items
FOR ALL
TO authenticated
USING (
  EXISTS (
    SELECT 1 FROM public.warehouse_expeditions e
    WHERE e.id = warehouse_expedition_unlinked_items.expedition_id
    AND (public.has_role(auth.uid(), 'super_admin') OR public.is_member_of_company_or_parent(auth.uid(), e.company_id))
  )
)
WITH CHECK (
  EXISTS (
    SELECT 1 FROM public.warehouse_expeditions e
    WHERE e.id = warehouse_expedition_unlinked_items.expedition_id
    AND (public.has_role(auth.uid(), 'super_admin') OR public.is_member_of_company_or_parent(auth.uid(), e.company_id))
  )
);