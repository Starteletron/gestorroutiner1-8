-- Allow employees to see their own financial transactions (linked via member_id)
CREATE POLICY "members_view_own_transactions"
ON public.company_financial_transactions FOR SELECT
TO authenticated
USING (
  member_id IS NOT NULL 
  AND EXISTS (
    SELECT 1 FROM public.company_members
    WHERE company_members.id = company_financial_transactions.member_id
      AND company_members.user_id = auth.uid()
      AND company_members.status = 'ativo'
  )
);