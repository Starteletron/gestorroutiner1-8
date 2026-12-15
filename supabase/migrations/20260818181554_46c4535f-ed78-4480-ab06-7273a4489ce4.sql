SELECT pg_get_functiondef(p.oid) 
FROM pg_proc p 
JOIN pg_namespace n ON p.pronamespace = n.oid 
WHERE n.nspname = 'public' 
AND p.proname = 'process_merchandise_return';

SELECT 
    t.relname as table_name,
    p.polname as policy_name,
    p.polcmd as command,
    pg_get_expr(p.polqual, p.polrelid) as filter,
    pg_get_expr(p.polwithcheck, p.polrelid) as check
FROM pg_policy p
JOIN pg_class t ON p.polrelid = t.oid
JOIN pg_namespace n ON t.relnamespace = n.oid
WHERE n.nspname = 'public'
AND t.relname = 'warehouse_stock_movements';

DROP POLICY IF EXISTS "Users can insert their company movements" ON public.warehouse_stock_movements;
DROP POLICY IF EXISTS "Users can view their company movements" ON public.warehouse_stock_movements;

CREATE POLICY "Users can insert their company movements"
ON public.warehouse_stock_movements
FOR INSERT
TO authenticated
WITH CHECK (is_company_member(auth.uid(), company_id));

CREATE POLICY "Users can view their company movements"
ON public.warehouse_stock_movements
FOR SELECT
TO authenticated
USING (is_company_member(auth.uid(), company_id));

GRANT SELECT, INSERT ON public.warehouse_stock_movements TO authenticated;
GRANT ALL ON public.warehouse_stock_movements TO service_role;