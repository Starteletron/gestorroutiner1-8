CREATE OR REPLACE FUNCTION public.is_member_of_company_group(_user_id uuid, _company_id uuid)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path TO 'public'
AS $$
  WITH target_company AS (
    SELECT COALESCE(c.matriz_id, c.id) AS root_id
    FROM public.companies c
    WHERE c.id = _company_id
  )
  SELECT EXISTS (
    SELECT 1
    FROM target_company tc
    JOIN public.company_members cm
      ON cm.user_id = _user_id
     AND cm.status = 'ativo'
    JOIN public.companies member_company
      ON member_company.id = cm.company_id
    WHERE COALESCE(member_company.matriz_id, member_company.id) = tc.root_id
  ) OR EXISTS (
    SELECT 1
    FROM target_company tc
    JOIN public.profiles p
      ON p.id = _user_id
    JOIN public.companies profile_company
      ON profile_company.id = p.company_id
    WHERE COALESCE(profile_company.matriz_id, profile_company.id) = tc.root_id
  )
$$;

CREATE POLICY "Company group members can view shared warehouses"
ON public.warehouses
FOR SELECT
TO authenticated
USING (
  public.is_member_of_company_group(auth.uid(), company_id)
);