DROP POLICY IF EXISTS "Users can view expeditions of accessible companies" ON public.warehouse_expeditions;
DROP POLICY IF EXISTS "Users can update expeditions of accessible companies" ON public.warehouse_expeditions;
DROP POLICY IF EXISTS "Users can delete expeditions of accessible companies" ON public.warehouse_expeditions;

CREATE POLICY "Users can view expeditions of accessible companies"
ON public.warehouse_expeditions FOR SELECT
USING (can_access_company(auth.uid(), company_id) OR is_member_of_company_or_parent(auth.uid(), company_id));

CREATE POLICY "Users can update expeditions of accessible companies"
ON public.warehouse_expeditions FOR UPDATE
USING (can_access_company(auth.uid(), company_id) OR is_member_of_company_or_parent(auth.uid(), company_id));

CREATE POLICY "Users can delete expeditions of accessible companies"
ON public.warehouse_expeditions FOR DELETE
USING (can_access_company(auth.uid(), company_id) OR is_member_of_company_or_parent(auth.uid(), company_id));