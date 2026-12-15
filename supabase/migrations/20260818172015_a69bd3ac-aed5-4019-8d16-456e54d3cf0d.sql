REVOKE ALL ON FUNCTION public.process_merchandise_return(uuid, uuid, jsonb) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.process_merchandise_return(uuid, uuid, jsonb) FROM anon, authenticated;
GRANT EXECUTE ON FUNCTION public.process_merchandise_return(uuid, uuid, jsonb) TO authenticated;
GRANT EXECUTE ON FUNCTION public.process_merchandise_return(uuid, uuid, jsonb) TO service_role;