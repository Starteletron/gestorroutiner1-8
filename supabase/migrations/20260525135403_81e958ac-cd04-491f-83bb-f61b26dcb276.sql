
-- 1. Financial transaction attachments: enforce company access
DROP POLICY IF EXISTS "Users can view attachments of their company transactions" ON public.company_financial_transaction_attachments;
DROP POLICY IF EXISTS "Users can insert attachments to their company transactions" ON public.company_financial_transaction_attachments;
DROP POLICY IF EXISTS "Users can delete attachments from their company transactions" ON public.company_financial_transaction_attachments;

CREATE POLICY "Users can view attachments of their company transactions"
ON public.company_financial_transaction_attachments
FOR SELECT
USING (
  can_access_company_financials(
    auth.uid(),
    (SELECT t.company_id FROM public.company_financial_transactions t WHERE t.id = transaction_id)
  )
);

CREATE POLICY "Users can insert attachments to their company transactions"
ON public.company_financial_transaction_attachments
FOR INSERT
WITH CHECK (
  can_access_company_financials(
    auth.uid(),
    (SELECT t.company_id FROM public.company_financial_transactions t WHERE t.id = transaction_id)
  )
);

CREATE POLICY "Users can delete attachments from their company transactions"
ON public.company_financial_transaction_attachments
FOR DELETE
USING (
  can_access_company_financials(
    auth.uid(),
    (SELECT t.company_id FROM public.company_financial_transactions t WHERE t.id = transaction_id)
  )
);

-- 2. company_store_config: revoke anon access to Instagram tokens
REVOKE SELECT (instagram_access_token, instagram_user_id) ON public.company_store_config FROM anon;

-- 3. kit_instances: remove anonymous public read access
DROP POLICY IF EXISTS "Public can view kit instances of active stores" ON public.kit_instances;

-- 4. product_serial_numbers: remove anonymous public read access
DROP POLICY IF EXISTS "Allow public read-only access to serials with active store" ON public.product_serial_numbers;
