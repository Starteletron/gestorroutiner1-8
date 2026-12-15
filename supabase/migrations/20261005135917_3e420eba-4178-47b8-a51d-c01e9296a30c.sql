CREATE TABLE public.whatsapp_connections (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL REFERENCES public.tenants(id) ON DELETE RESTRICT,
  company_id uuid REFERENCES public.companies(id) ON DELETE RESTRICT,
  owner_type text NOT NULL CHECK (owner_type IN ('TENANT','COMPANY')),
  owner_id uuid NOT NULL,
  provider text NOT NULL DEFAULT 'uazapi',
  instance_id text UNIQUE,
  name text NOT NULL,
  phone_number text,
  status text NOT NULL DEFAULT 'DISCONNECTED' CHECK (status IN ('DISCONNECTED','CONNECTING','CONNECTED','FAILED','ARCHIVED')),
  is_default boolean NOT NULL DEFAULT true,
  last_status_at timestamptz,
  created_by uuid,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT whatsapp_owner_shape CHECK (
    (owner_type = 'TENANT' AND company_id IS NULL AND owner_id = tenant_id)
    OR (owner_type = 'COMPANY' AND company_id IS NOT NULL AND owner_id = company_id)
  )
);
CREATE UNIQUE INDEX whatsapp_conn_default_tenant ON public.whatsapp_connections(tenant_id) WHERE owner_type='TENANT' AND is_default AND status <> 'ARCHIVED';
CREATE UNIQUE INDEX whatsapp_conn_default_company ON public.whatsapp_connections(company_id) WHERE owner_type='COMPANY' AND is_default AND status <> 'ARCHIVED';
CREATE INDEX whatsapp_conn_owner_idx ON public.whatsapp_connections(owner_type, owner_id);

GRANT SELECT ON public.whatsapp_connections TO authenticated;
GRANT ALL ON public.whatsapp_connections TO service_role;
ALTER TABLE public.whatsapp_connections ENABLE ROW LEVEL SECURITY;

CREATE OR REPLACE FUNCTION public.whatsapp_validate_connection()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE _t uuid;
BEGIN
  IF NEW.owner_type = 'COMPANY' THEN
    SELECT tenant_id INTO _t FROM public.companies WHERE id = NEW.company_id;
    IF _t IS NULL OR _t <> NEW.tenant_id THEN
      RAISE EXCEPTION 'Empresa não pertence ao tenant da conexão';
    END IF;
  END IF;
  NEW.updated_at = now();
  RETURN NEW;
END $$;
CREATE TRIGGER whatsapp_connections_validate BEFORE INSERT OR UPDATE ON public.whatsapp_connections
FOR EACH ROW EXECUTE FUNCTION public.whatsapp_validate_connection();

-- Can the user operate/see this connection as owner (not Master monitoring)?
CREATE OR REPLACE FUNCTION public.whatsapp_is_connection_owner(_user_id uuid, _connection_id uuid)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.whatsapp_connections c
    WHERE c.id = _connection_id AND (
      (c.owner_type = 'TENANT' AND EXISTS (
        SELECT 1 FROM public.profiles p
        WHERE p.id = _user_id AND p.user_type = 'internal' AND p.tenant_id = c.tenant_id))
      OR
      (c.owner_type = 'COMPANY' AND EXISTS (
        SELECT 1 FROM public.company_members m
        WHERE m.user_id = _user_id AND m.company_id = c.company_id AND m.status = 'ativo'))
    )
  )
$$;
REVOKE EXECUTE ON FUNCTION public.whatsapp_is_connection_owner(uuid, uuid) FROM anon;

CREATE POLICY "wa_conn_owner_select" ON public.whatsapp_connections FOR SELECT TO authenticated
USING (public.whatsapp_is_connection_owner(auth.uid(), id) OR public.is_super_admin(auth.uid()));

CREATE TABLE public.whatsapp_connection_secrets (
  connection_id uuid PRIMARY KEY REFERENCES public.whatsapp_connections(id) ON DELETE CASCADE,
  instance_token text,
  webhook_secret text NOT NULL DEFAULT encode(gen_random_bytes(24), 'hex'),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
REVOKE ALL ON public.whatsapp_connection_secrets FROM anon, authenticated;
GRANT ALL ON public.whatsapp_connection_secrets TO service_role;
ALTER TABLE public.whatsapp_connection_secrets ENABLE ROW LEVEL SECURITY;

CREATE TABLE public.whatsapp_messages (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  connection_id uuid REFERENCES public.whatsapp_connections(id) ON DELETE SET NULL,
  owner_type_snapshot text NOT NULL,
  owner_id_snapshot uuid NOT NULL,
  tenant_id uuid NOT NULL,
  company_id uuid,
  direction text NOT NULL DEFAULT 'outbound' CHECK (direction IN ('outbound','inbound')),
  from_phone text,
  to_phone text NOT NULL,
  message_type text NOT NULL DEFAULT 'text',
  content text,
  document_ref text,
  status text NOT NULL DEFAULT 'pending',
  external_message_id text,
  error text,
  created_by uuid,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX whatsapp_messages_conn_idx ON public.whatsapp_messages(connection_id, created_at DESC);
CREATE INDEX whatsapp_messages_ext_idx ON public.whatsapp_messages(external_message_id);
GRANT SELECT ON public.whatsapp_messages TO authenticated;
GRANT ALL ON public.whatsapp_messages TO service_role;
ALTER TABLE public.whatsapp_messages ENABLE ROW LEVEL SECURITY;
-- Restrictive: Master never reads messages regardless of other policies
CREATE POLICY "wa_msg_block_master" ON public.whatsapp_messages AS RESTRICTIVE FOR SELECT TO authenticated
USING (NOT public.is_super_admin(auth.uid()));
CREATE POLICY "wa_msg_owner_select" ON public.whatsapp_messages FOR SELECT TO authenticated
USING (connection_id IS NOT NULL AND public.whatsapp_is_connection_owner(auth.uid(), connection_id));

CREATE TABLE public.whatsapp_events_log (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  connection_id uuid REFERENCES public.whatsapp_connections(id) ON DELETE SET NULL,
  event_key text UNIQUE,
  event_type text,
  payload jsonb,
  created_at timestamptz NOT NULL DEFAULT now()
);
REVOKE ALL ON public.whatsapp_events_log FROM anon, authenticated;
GRANT ALL ON public.whatsapp_events_log TO service_role;
ALTER TABLE public.whatsapp_events_log ENABLE ROW LEVEL SECURITY;

ALTER PUBLICATION supabase_realtime ADD TABLE public.whatsapp_connections;
ALTER PUBLICATION supabase_realtime ADD TABLE public.whatsapp_messages;