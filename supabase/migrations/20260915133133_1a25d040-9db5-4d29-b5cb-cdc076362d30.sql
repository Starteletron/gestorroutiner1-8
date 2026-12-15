REVOKE ALL ON FUNCTION public.handle_warehouse_stock_movement_v3() FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.handle_warehouse_stock_movement_v3() TO service_role;

REVOKE ALL ON FUNCTION public.process_merchandise_return(uuid, uuid, jsonb, uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.process_merchandise_return(uuid, uuid, jsonb, uuid) TO authenticated, service_role;