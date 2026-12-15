REVOKE ALL ON FUNCTION public.sync_lavajato_order_financial_status() FROM PUBLIC;
REVOKE ALL ON FUNCTION public.sync_lavajato_order_financial_status() FROM anon;
REVOKE ALL ON FUNCTION public.sync_lavajato_order_financial_status() FROM authenticated;
GRANT EXECUTE ON FUNCTION public.sync_lavajato_order_financial_status() TO service_role;