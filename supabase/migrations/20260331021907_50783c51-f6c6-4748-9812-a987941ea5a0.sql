-- Allow company members with PDV access to update purchase_items (for receiving workflow)
CREATE POLICY "Company members can update purchase items for receiving"
ON public.purchase_items
FOR UPDATE
TO authenticated
USING (
  purchase_id IN (
    SELECT p.id FROM purchases p
    WHERE p.company_id IN (
      SELECT cm.company_id FROM company_members cm
      WHERE cm.user_id = auth.uid() AND cm.status = 'ativo'
    )
  )
)
WITH CHECK (
  purchase_id IN (
    SELECT p.id FROM purchases p
    WHERE p.company_id IN (
      SELECT cm.company_id FROM company_members cm
      WHERE cm.user_id = auth.uid() AND cm.status = 'ativo'
    )
  )
);

-- Allow company members to update purchases status for receiving workflow
CREATE POLICY "Company members can update purchases for receiving"
ON public.purchases
FOR UPDATE
TO authenticated
USING (
  company_id IN (
    SELECT cm.company_id FROM company_members cm
    WHERE cm.user_id = auth.uid() AND cm.status = 'ativo'
  )
)
WITH CHECK (
  company_id IN (
    SELECT cm.company_id FROM company_members cm
    WHERE cm.user_id = auth.uid() AND cm.status = 'ativo'
  )
);