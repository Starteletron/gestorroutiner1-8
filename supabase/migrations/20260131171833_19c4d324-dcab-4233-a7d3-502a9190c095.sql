-- Allow client (external) users to cancel their own requests (status transition to 'cancelada')

ALTER TABLE public.client_requests ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Client users can cancel own requests" ON public.client_requests;

CREATE POLICY "Client users can cancel own requests"
ON public.client_requests
FOR UPDATE
USING (
  user_id = auth.uid()
  AND status IN ('aberta', 'em_andamento')
  AND company_id IN (
    SELECT p.company_id
    FROM public.profiles p
    WHERE p.id = auth.uid()
  )
)
WITH CHECK (
  user_id = auth.uid()
  AND status = 'cancelada'
  AND company_id IN (
    SELECT p.company_id
    FROM public.profiles p
    WHERE p.id = auth.uid()
  )
);
