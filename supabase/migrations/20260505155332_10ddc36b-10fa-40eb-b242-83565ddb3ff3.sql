-- Add the new column to track if the client informed the payment for general taxes
ALTER TABLE public.company_tax_documents 
ADD COLUMN IF NOT EXISTS client_informed_payment BOOLEAN DEFAULT false;

-- Create/Update RLS policy for clients to update their own documents
CREATE POLICY "Clients can inform payment for their tax documents"
ON public.company_tax_documents
FOR UPDATE
TO authenticated
USING (company_id IN (SELECT id FROM public.companies))
WITH CHECK (company_id IN (SELECT id FROM public.companies));
