CREATE POLICY "Internal and members delete orders"
ON public.store_orders
FOR DELETE
TO authenticated
USING (
  is_company_member(auth.uid(), company_id)
  OR (
    is_internal_user(auth.uid())
    AND EXISTS (
      SELECT 1
      FROM public.companies c
      WHERE c.id = store_orders.company_id
        AND c.tenant_id = get_user_tenant_id(auth.uid())
    )
  )
);