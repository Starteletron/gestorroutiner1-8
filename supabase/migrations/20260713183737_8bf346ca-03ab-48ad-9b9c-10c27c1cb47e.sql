DROP POLICY IF EXISTS "Users can insert receiving records for their companies" ON public.purchase_receiving;
DROP POLICY IF EXISTS "Users can view receiving records for their companies" ON public.purchase_receiving;
DROP POLICY IF EXISTS "Users can update receiving records for their companies" ON public.purchase_receiving;
DROP POLICY IF EXISTS "Users can delete receiving records for their companies" ON public.purchase_receiving;

CREATE POLICY "Company group members can insert receiving"
ON public.purchase_receiving FOR INSERT TO authenticated
WITH CHECK (
  can_access_company(auth.uid(), company_id)
  OR is_member_of_company_or_parent(auth.uid(), company_id)
  OR is_member_of_company_group(auth.uid(), company_id)
);

CREATE POLICY "Company group members can view receiving"
ON public.purchase_receiving FOR SELECT TO authenticated
USING (
  can_access_company(auth.uid(), company_id)
  OR is_member_of_company_or_parent(auth.uid(), company_id)
  OR is_member_of_company_group(auth.uid(), company_id)
);

CREATE POLICY "Company group members can update receiving"
ON public.purchase_receiving FOR UPDATE TO authenticated
USING (
  can_access_company(auth.uid(), company_id)
  OR is_member_of_company_or_parent(auth.uid(), company_id)
  OR is_member_of_company_group(auth.uid(), company_id)
);

CREATE POLICY "Company group members can delete receiving"
ON public.purchase_receiving FOR DELETE TO authenticated
USING (
  can_access_company(auth.uid(), company_id)
  OR is_member_of_company_or_parent(auth.uid(), company_id)
  OR is_member_of_company_group(auth.uid(), company_id)
);