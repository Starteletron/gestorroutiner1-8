-- Create a SECURITY DEFINER function to check if user is a member of a company
CREATE OR REPLACE FUNCTION public.is_company_member(_user_id uuid, _company_id uuid)
RETURNS boolean
LANGUAGE sql
STABLE SECURITY DEFINER
SET search_path = 'public'
AS $$
  SELECT EXISTS (
    SELECT 1 
    FROM public.company_members
    WHERE user_id = _user_id 
      AND company_id = _company_id
      AND status = 'ativo'
  )
$$;

-- Drop and recreate the client view policy using the SECURITY DEFINER function
DROP POLICY IF EXISTS "Clients can view their company tax documents" ON public.company_tax_documents;

CREATE POLICY "Clients can view their company tax documents"
ON public.company_tax_documents
FOR SELECT
USING (
  public.is_company_member(auth.uid(), company_id)
);