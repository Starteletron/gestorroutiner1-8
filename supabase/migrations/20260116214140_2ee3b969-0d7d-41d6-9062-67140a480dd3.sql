-- Add RLS policy for clients to view their company taxes
CREATE POLICY "Clients can view their company taxes"
ON public.company_taxes
FOR SELECT
USING (is_company_member(auth.uid(), company_id));