-- Allow internal users to delete sales for companies in their tenant
CREATE POLICY "Internal users can delete tenant sales"
ON public.sales
FOR DELETE
USING (
  is_internal_user(auth.uid())
  AND EXISTS (
    SELECT 1 FROM companies c
    WHERE c.id = sales.company_id
      AND c.tenant_id = get_user_tenant_id(auth.uid())
  )
);

-- Allow internal users to delete sale_items for companies in their tenant
CREATE POLICY "Internal users can delete tenant sale items"
ON public.sale_items
FOR DELETE
USING (
  is_internal_user(auth.uid())
  AND EXISTS (
    SELECT 1 FROM sales s
    JOIN companies c ON c.id = s.company_id
    WHERE s.id = sale_items.sale_id
      AND c.tenant_id = get_user_tenant_id(auth.uid())
  )
);