CREATE POLICY "Company users can view lavajato invoices"
ON public.fiscal_invoices
FOR SELECT
TO authenticated
USING (
  origin_type = 'lavajato'
  AND public.can_access_company(auth.uid(), company_id)
);