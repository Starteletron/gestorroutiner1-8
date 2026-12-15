REVOKE EXECUTE ON FUNCTION public.process_merchandise_return(uuid, uuid, jsonb, uuid) FROM public;
GRANT EXECUTE ON FUNCTION public.process_merchandise_return(uuid, uuid, jsonb, uuid) TO authenticated;
GRANT EXECUTE ON FUNCTION public.process_merchandise_return(uuid, uuid, jsonb, uuid) TO service_role;