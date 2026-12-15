
-- Update is_company_member with correct enum labels
CREATE OR REPLACE FUNCTION public.is_company_member(_user_id uuid, _company_id uuid)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.profiles
    WHERE id = _user_id 
    AND company_id = _company_id
  ) OR EXISTS (
    SELECT 1 FROM public.user_roles
    WHERE user_id = _user_id 
    AND role IN ('super_admin', 'socio_admin')
  );
$$;

GRANT ALL ON public.warehouse_stock_movements TO authenticated;
GRANT ALL ON public.warehouse_stock_movements TO service_role;

DROP POLICY IF EXISTS "Users can insert their company movements" ON public.warehouse_stock_movements;
CREATE POLICY "Users can insert their company movements"
ON public.warehouse_stock_movements
FOR INSERT
TO authenticated
WITH CHECK (public.is_company_member(auth.uid(), company_id));

DROP POLICY IF EXISTS "Users can view their company movements" ON public.warehouse_stock_movements;
CREATE POLICY "Users can view their company movements"
ON public.warehouse_stock_movements
FOR SELECT
TO authenticated
USING (public.is_company_member(auth.uid(), company_id));
