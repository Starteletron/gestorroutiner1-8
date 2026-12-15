REVOKE EXECUTE ON FUNCTION public.whatsapp_validate_connection() FROM PUBLIC, anon, authenticated;
REVOKE EXECUTE ON FUNCTION public.whatsapp_is_connection_owner(uuid, uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.whatsapp_is_connection_owner(uuid, uuid) TO authenticated, service_role;
CREATE POLICY "wa_secrets_deny_all" ON public.whatsapp_connection_secrets FOR ALL TO authenticated, anon USING (false) WITH CHECK (false);
CREATE POLICY "wa_events_deny_all" ON public.whatsapp_events_log FOR ALL TO authenticated, anon USING (false) WITH CHECK (false);