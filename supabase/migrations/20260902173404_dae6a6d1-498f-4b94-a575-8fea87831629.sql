GRANT SELECT, UPDATE ON public.installment_payments TO authenticated;

CREATE POLICY "Clients can view their installment payments"
ON public.installment_payments
FOR SELECT
TO authenticated
USING (EXISTS (
  SELECT 1 FROM public.company_installments ci
  WHERE ci.id = installment_payments.installment_id
    AND public.can_access_company(auth.uid(), ci.company_id)
));

CREATE POLICY "Clients can inform payment for their installment payments"
ON public.installment_payments
FOR UPDATE
TO authenticated
USING (EXISTS (
  SELECT 1 FROM public.company_installments ci
  WHERE ci.id = installment_payments.installment_id
    AND public.can_access_company(auth.uid(), ci.company_id)
))
WITH CHECK (EXISTS (
  SELECT 1 FROM public.company_installments ci
  WHERE ci.id = installment_payments.installment_id
    AND public.can_access_company(auth.uid(), ci.company_id)
));