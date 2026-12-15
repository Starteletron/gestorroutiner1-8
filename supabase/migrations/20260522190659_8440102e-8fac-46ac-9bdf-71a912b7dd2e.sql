
-- 1) company_tax_documents: restrict UPDATE to company members / internal users
DROP POLICY IF EXISTS "Clients can inform payment for their tax documents" ON public.company_tax_documents;
CREATE POLICY "Clients can inform payment for their tax documents"
ON public.company_tax_documents
FOR UPDATE
TO authenticated
USING (public.can_access_company(auth.uid(), company_id))
WITH CHECK (public.can_access_company(auth.uid(), company_id));

-- 2) installment_documents: restrict UPDATE to company members
DROP POLICY IF EXISTS "Clients can inform payment for their documents" ON public.installment_documents;
CREATE POLICY "Clients can inform payment for their documents"
ON public.installment_documents
FOR UPDATE
TO authenticated
USING (EXISTS (
  SELECT 1 FROM public.company_installments ci
  WHERE ci.id = installment_documents.installment_id
    AND public.can_access_company(auth.uid(), ci.company_id)
))
WITH CHECK (EXISTS (
  SELECT 1 FROM public.company_installments ci
  WHERE ci.id = installment_documents.installment_id
    AND public.can_access_company(auth.uid(), ci.company_id)
));

-- 3) warehouse_separation_items: scope by parent separation's company
DROP POLICY IF EXISTS "Users can view separation items" ON public.warehouse_separation_items;
DROP POLICY IF EXISTS "Users can insert separation items" ON public.warehouse_separation_items;
DROP POLICY IF EXISTS "Users can update separation items" ON public.warehouse_separation_items;
DROP POLICY IF EXISTS "Users can delete separation items" ON public.warehouse_separation_items;

CREATE POLICY "Members can view separation items"
ON public.warehouse_separation_items
FOR SELECT
TO authenticated
USING (EXISTS (
  SELECT 1 FROM public.warehouse_separations s
  WHERE s.id = warehouse_separation_items.separation_id
    AND public.can_access_company(auth.uid(), s.company_id)
));

CREATE POLICY "Members can insert separation items"
ON public.warehouse_separation_items
FOR INSERT
TO authenticated
WITH CHECK (EXISTS (
  SELECT 1 FROM public.warehouse_separations s
  WHERE s.id = warehouse_separation_items.separation_id
    AND public.can_access_company(auth.uid(), s.company_id)
));

CREATE POLICY "Members can update separation items"
ON public.warehouse_separation_items
FOR UPDATE
TO authenticated
USING (EXISTS (
  SELECT 1 FROM public.warehouse_separations s
  WHERE s.id = warehouse_separation_items.separation_id
    AND public.can_access_company(auth.uid(), s.company_id)
))
WITH CHECK (EXISTS (
  SELECT 1 FROM public.warehouse_separations s
  WHERE s.id = warehouse_separation_items.separation_id
    AND public.can_access_company(auth.uid(), s.company_id)
));

CREATE POLICY "Members can delete separation items"
ON public.warehouse_separation_items
FOR DELETE
TO authenticated
USING (EXISTS (
  SELECT 1 FROM public.warehouse_separations s
  WHERE s.id = warehouse_separation_items.separation_id
    AND public.can_access_company(auth.uid(), s.company_id)
));

-- 4) waveerp_integrations: scope all CRUD by company membership
DROP POLICY IF EXISTS "Users can view their company's WaveERP integration" ON public.waveerp_integrations;
DROP POLICY IF EXISTS "Users can insert their company's WaveERP integration" ON public.waveerp_integrations;
DROP POLICY IF EXISTS "Users can update their company's WaveERP integration" ON public.waveerp_integrations;
DROP POLICY IF EXISTS "Users can delete their company's WaveERP integration" ON public.waveerp_integrations;

CREATE POLICY "Members can view WaveERP integration"
ON public.waveerp_integrations
FOR SELECT
TO authenticated
USING (public.can_access_company(auth.uid(), company_id));

CREATE POLICY "Members can insert WaveERP integration"
ON public.waveerp_integrations
FOR INSERT
TO authenticated
WITH CHECK (public.can_access_company(auth.uid(), company_id));

CREATE POLICY "Members can update WaveERP integration"
ON public.waveerp_integrations
FOR UPDATE
TO authenticated
USING (public.can_access_company(auth.uid(), company_id))
WITH CHECK (public.can_access_company(auth.uid(), company_id));

CREATE POLICY "Members can delete WaveERP integration"
ON public.waveerp_integrations
FOR DELETE
TO authenticated
USING (public.can_access_company(auth.uid(), company_id));

-- 5) company_store_config: scope the public policy to anon only and revoke sensitive cols from anon
DROP POLICY IF EXISTS "Public can view active store configurations" ON public.company_store_config;
CREATE POLICY "Public can view active store configurations"
ON public.company_store_config
FOR SELECT
TO anon
USING (ativo = true);

REVOKE SELECT (instagram_access_token, instagram_user_id) ON public.company_store_config FROM anon;
