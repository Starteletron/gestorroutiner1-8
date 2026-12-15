DROP POLICY IF EXISTS "Users can view expedition items" ON public.warehouse_expedition_items;
CREATE POLICY "Users can view expedition items"
ON public.warehouse_expedition_items
FOR SELECT
USING (EXISTS (
  SELECT 1 FROM public.warehouse_expeditions e
  WHERE e.id = warehouse_expedition_items.expedition_id
    AND (
      public.is_super_admin(auth.uid())
      OR public.can_access_company(auth.uid(), e.company_id)
      OR public.is_member_of_company_or_parent(auth.uid(), e.company_id)
    )
));