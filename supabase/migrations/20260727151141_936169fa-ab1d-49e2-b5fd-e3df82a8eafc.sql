DROP POLICY IF EXISTS "Client users can create requests for own company" ON public.client_requests;
CREATE POLICY "Client users can create requests for own company"
ON public.client_requests
FOR INSERT
TO authenticated
WITH CHECK (
  user_id = auth.uid()
  AND public.is_member_of_company_or_parent(auth.uid(), company_id)
);

DROP POLICY IF EXISTS "Client users can view own company requests" ON public.client_requests;
CREATE POLICY "Client users can view own company requests"
ON public.client_requests
FOR SELECT
TO authenticated
USING (public.is_member_of_company_or_parent(auth.uid(), company_id));

DROP POLICY IF EXISTS "Client users can cancel own requests" ON public.client_requests;
CREATE POLICY "Client users can cancel own requests"
ON public.client_requests
FOR UPDATE
TO authenticated
USING (
  user_id = auth.uid()
  AND status = ANY (ARRAY['aberta'::text, 'em_andamento'::text])
  AND public.is_member_of_company_or_parent(auth.uid(), company_id)
)
WITH CHECK (
  user_id = auth.uid()
  AND status = 'cancelada'::text
  AND public.is_member_of_company_or_parent(auth.uid(), company_id)
);