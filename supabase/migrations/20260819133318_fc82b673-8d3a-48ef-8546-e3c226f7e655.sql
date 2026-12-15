-- 1. Ensure RLS is enabled
ALTER TABLE public.warehouse_stock_movements ENABLE ROW LEVEL SECURITY;

-- 2. Drop old policies that might use company_id = auth.uid()
DROP POLICY IF EXISTS "Users can view their company movements" ON public.warehouse_stock_movements;
DROP POLICY IF EXISTS "Users can insert their company movements" ON public.warehouse_stock_movements;

-- 3. Create robust policies using is_company_member
CREATE POLICY "Users can view their company movements"
ON public.warehouse_stock_movements FOR SELECT
TO authenticated
USING (public.is_company_member(auth.uid(), company_id));

CREATE POLICY "Users can insert their company movements"
ON public.warehouse_stock_movements FOR INSERT
TO authenticated
WITH CHECK (public.is_company_member(auth.uid(), company_id));

-- 4. Restrict execution of process_merchandise_return to prevent linter warnings
-- Revoke from public, anon, and authenticated
REVOKE EXECUTE ON FUNCTION public.process_merchandise_return(uuid, uuid, jsonb, uuid) FROM PUBLIC;
REVOKE EXECUTE ON FUNCTION public.process_merchandise_return(uuid, uuid, jsonb, uuid) FROM anon, authenticated;

-- Grant only to authenticated and service_role
GRANT EXECUTE ON FUNCTION public.process_merchandise_return(uuid, uuid, jsonb, uuid) TO authenticated, service_role;
