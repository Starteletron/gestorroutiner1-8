DROP POLICY IF EXISTS "Users can create expeditions for accessible companies" ON public.warehouse_expeditions;
CREATE POLICY "Users can create expeditions for accessible companies"
ON public.warehouse_expeditions
FOR INSERT
TO authenticated
WITH CHECK (
  public.is_super_admin(auth.uid()) OR 
  public.can_access_company(auth.uid(), company_id)
);

DROP POLICY IF EXISTS "Users can delete expeditions of accessible companies" ON public.warehouse_expeditions;
CREATE POLICY "Users can delete expeditions of accessible companies"
ON public.warehouse_expeditions
FOR DELETE
TO authenticated
USING (
  public.is_super_admin(auth.uid()) OR 
  public.can_access_company(auth.uid(), company_id) OR 
  public.is_member_of_company_or_parent(auth.uid(), company_id)
);

DROP POLICY IF EXISTS "Users can update expeditions of accessible companies" ON public.warehouse_expeditions;
CREATE POLICY "Users can update expeditions of accessible companies"
ON public.warehouse_expeditions
FOR UPDATE
TO authenticated
USING (
  public.is_super_admin(auth.uid()) OR 
  public.can_access_company(auth.uid(), company_id) OR 
  public.is_member_of_company_or_parent(auth.uid(), company_id)
)
WITH CHECK (
  public.is_super_admin(auth.uid()) OR 
  public.can_access_company(auth.uid(), company_id) OR 
  public.is_member_of_company_or_parent(auth.uid(), company_id)
);

DROP POLICY IF EXISTS "Users can view expeditions of accessible companies" ON public.warehouse_expeditions;
CREATE POLICY "Users can view expeditions of accessible companies"
ON public.warehouse_expeditions
FOR SELECT
TO authenticated
USING (
  public.is_super_admin(auth.uid()) OR 
  public.can_access_company(auth.uid(), company_id) OR 
  public.is_member_of_company_or_parent(auth.uid(), company_id)
);