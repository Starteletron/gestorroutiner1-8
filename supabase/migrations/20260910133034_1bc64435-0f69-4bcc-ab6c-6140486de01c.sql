REVOKE ALL ON FUNCTION public.process_merchandise_return(uuid, uuid, jsonb, uuid) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.process_merchandise_return(uuid, uuid, jsonb, uuid) FROM anon;
GRANT EXECUTE ON FUNCTION public.process_merchandise_return(uuid, uuid, jsonb, uuid) TO authenticated;
GRANT EXECUTE ON FUNCTION public.process_merchandise_return(uuid, uuid, jsonb, uuid) TO service_role;