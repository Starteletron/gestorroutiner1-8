CREATE POLICY "Company members can insert own bank_accounts"
ON public.company_bank_accounts FOR INSERT
WITH CHECK (EXISTS (
  SELECT 1 FROM public.company_members cm
  WHERE cm.company_id = company_bank_accounts.company_id
    AND cm.user_id = auth.uid()
    AND cm.status = 'ativo'
));

CREATE POLICY "Company members can update own bank_accounts"
ON public.company_bank_accounts FOR UPDATE
USING (EXISTS (
  SELECT 1 FROM public.company_members cm
  WHERE cm.company_id = company_bank_accounts.company_id
    AND cm.user_id = auth.uid()
    AND cm.status = 'ativo'
))
WITH CHECK (EXISTS (
  SELECT 1 FROM public.company_members cm
  WHERE cm.company_id = company_bank_accounts.company_id
    AND cm.user_id = auth.uid()
    AND cm.status = 'ativo'
));

CREATE POLICY "Company members can delete own bank_accounts"
ON public.company_bank_accounts FOR DELETE
USING (EXISTS (
  SELECT 1 FROM public.company_members cm
  WHERE cm.company_id = company_bank_accounts.company_id
    AND cm.user_id = auth.uid()
    AND cm.status = 'ativo'
));

GRANT SELECT, INSERT, UPDATE, DELETE ON public.company_bank_accounts TO authenticated;