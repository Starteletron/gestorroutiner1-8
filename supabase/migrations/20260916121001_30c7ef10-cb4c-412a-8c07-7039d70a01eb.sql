CREATE POLICY "Lava-jato operators can manage company customers"
ON public.pdv_customers
FOR ALL
TO authenticated
USING (
  public.can_access_company(auth.uid(), company_id)
  AND EXISTS (
    SELECT 1
    FROM public.lavajato_settings ls
    WHERE ls.company_id = pdv_customers.company_id
      AND ls.ativo = true
  )
)
WITH CHECK (
  public.can_access_company(auth.uid(), company_id)
  AND EXISTS (
    SELECT 1
    FROM public.lavajato_settings ls
    WHERE ls.company_id = pdv_customers.company_id
      AND ls.ativo = true
  )
);