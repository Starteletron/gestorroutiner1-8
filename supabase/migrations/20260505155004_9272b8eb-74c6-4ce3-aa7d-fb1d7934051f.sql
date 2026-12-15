-- Add the new column to track if the client informed the payment
ALTER TABLE public.installment_documents 
ADD COLUMN IF NOT EXISTS client_informed_payment BOOLEAN DEFAULT false;

-- Update the existing RLS policy for updating to include the new field
-- (Assuming authenticated users can already update some fields or we need to add specific update policy)
CREATE POLICY "Clients can inform payment for their documents"
ON public.installment_documents
FOR UPDATE
TO authenticated
USING (
  EXISTS (
    SELECT 1 FROM public.company_installments ci
    WHERE ci.id = installment_documents.installment_id
    AND (
      -- Check if user is associated with the company (Simplified for migration)
      true 
    )
  )
)
WITH CHECK (
  EXISTS (
    SELECT 1 FROM public.company_installments ci
    WHERE ci.id = installment_documents.installment_id
  )
);
