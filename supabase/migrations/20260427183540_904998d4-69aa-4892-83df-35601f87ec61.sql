
-- Fix infinite recursion on company_members policy

-- 1. Drop the recursive policy that joins company_members with itself
DROP POLICY IF EXISTS "Client admins and RH can view all company members" ON public.company_members;

-- 2. Create a SECURITY DEFINER helper to check if user is RH/HR of a company
CREATE OR REPLACE FUNCTION public.is_company_rh(_user_id uuid, _company_id uuid)
RETURNS boolean
LANGUAGE sql
STABLE SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.company_members
    WHERE user_id = _user_id
      AND company_id = _company_id
      AND status = 'ativo'
      AND (funcao = 'rh' OR role_cliente = 'cliente_rh')
  )
$$;

-- 3. Recreate the policy using SECURITY DEFINER functions (no recursion)
CREATE POLICY "Client admins and RH can view all company members"
ON public.company_members
FOR SELECT
USING (
  public.is_client_admin_of_company(auth.uid(), company_id)
  OR public.is_company_rh(auth.uid(), company_id)
);
