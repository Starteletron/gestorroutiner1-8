-- Add RLS policy to allow external clients (company members) to view their own DP pendencies
CREATE POLICY "Clientes podem ver suas próprias pendências DP"
ON public.dp_pendencies
FOR SELECT
USING (
  public.is_company_member(auth.uid(), company_id)
);