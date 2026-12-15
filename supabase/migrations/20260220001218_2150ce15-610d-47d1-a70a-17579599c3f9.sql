-- Drop the recursive policy
DROP POLICY IF EXISTS "Client admins can view all company members" ON public.company_members;

-- Create a security definer function to check if user is a client admin for a company
CREATE OR REPLACE FUNCTION public.is_client_admin_of_company(_user_id uuid, _company_id uuid)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.company_members
    WHERE user_id = _user_id
      AND company_id = _company_id
      AND status = 'ativo'
      AND role_cliente = 'cliente_admin'
  )
$$;

-- Create non-recursive policy using the function
CREATE POLICY "Client admins can view all company members"
ON public.company_members
FOR SELECT
USING (
  public.is_client_admin_of_company(auth.uid(), company_id)
);