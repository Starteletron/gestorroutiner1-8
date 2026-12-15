ALTER FUNCTION public.process_merchandise_return(UUID, JSONB, UUID, UUID, TEXT) SET search_path = public;
REVOKE EXECUTE ON FUNCTION public.process_merchandise_return(UUID, JSONB, UUID, UUID, TEXT) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.process_merchandise_return(UUID, JSONB, UUID, UUID, TEXT) TO authenticated;
