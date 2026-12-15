REVOKE ALL ON FUNCTION public.is_stocked_kit_product(uuid, uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.is_stocked_kit_product(uuid, uuid) TO authenticated, service_role;