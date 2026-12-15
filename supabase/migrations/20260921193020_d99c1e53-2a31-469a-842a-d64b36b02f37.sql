CREATE POLICY "Company users can delete lavajato sales"
ON public.sales
FOR DELETE
TO authenticated
USING (
  tipo_venda = 'lava-jato'
  AND public.can_access_company(auth.uid(), company_id)
);

CREATE POLICY "Company users can delete non-authorized lavajato invoices"
ON public.fiscal_invoices
FOR DELETE
TO authenticated
USING (
  origin_type = 'lavajato'
  AND status IS DISTINCT FROM 'authorized'
  AND public.can_access_company(auth.uid(), company_id)
);