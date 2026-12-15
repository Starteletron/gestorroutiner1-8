CREATE POLICY "Branch users can view matriz warehouses"
ON public.warehouses
FOR SELECT
USING (
  EXISTS (
    SELECT 1
    FROM public.companies c
    JOIN public.company_members cm
      ON cm.company_id = c.id
     AND cm.user_id = auth.uid()
     AND cm.status = 'ativo'
    WHERE c.matriz_id = warehouses.company_id
  )
);