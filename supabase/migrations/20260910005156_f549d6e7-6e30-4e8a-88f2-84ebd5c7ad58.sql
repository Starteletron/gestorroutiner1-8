ALTER TABLE public.installment_payments DROP CONSTRAINT IF EXISTS installment_payments_status_check;
ALTER TABLE public.installment_payments ADD CONSTRAINT installment_payments_status_check
  CHECK (status::text = ANY (ARRAY['pendente','paga','pago','informado','vencida']::text[]));

CREATE UNIQUE INDEX IF NOT EXISTS installment_payments_unique_parcela
  ON public.installment_payments (installment_id, numero_parcela);

GRANT SELECT, INSERT, UPDATE ON public.installment_payments TO authenticated;
GRANT ALL ON public.installment_payments TO service_role;

DROP POLICY IF EXISTS "Clients can create their installment payments" ON public.installment_payments;
CREATE POLICY "Clients can create their installment payments"
ON public.installment_payments
FOR INSERT
TO authenticated
WITH CHECK (EXISTS (
  SELECT 1 FROM public.company_installments ci
  WHERE ci.id = installment_payments.installment_id
    AND public.can_access_company(auth.uid(), ci.company_id)
));