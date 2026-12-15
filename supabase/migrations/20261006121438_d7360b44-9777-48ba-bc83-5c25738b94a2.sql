CREATE TABLE public.fiscal_reminder_log (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  idempotency_key text NOT NULL UNIQUE,
  tenant_id uuid,
  company_id uuid NOT NULL REFERENCES public.companies(id) ON DELETE CASCADE,
  source_type text NOT NULL,
  source_id uuid NOT NULL,
  due_date date NOT NULL,
  rule_days integer NOT NULL,
  channel text NOT NULL DEFAULT 'whatsapp',
  status text NOT NULL DEFAULT 'processing',
  pdf_attached boolean NOT NULL DEFAULT false,
  whatsapp_message_id uuid,
  trigger_source text NOT NULL DEFAULT 'cron',
  detail text,
  created_by uuid,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT ON public.fiscal_reminder_log TO authenticated;
GRANT ALL ON public.fiscal_reminder_log TO service_role;
ALTER TABLE public.fiscal_reminder_log ENABLE ROW LEVEL SECURITY;
CREATE POLICY "View reminders of accessible companies" ON public.fiscal_reminder_log
  FOR SELECT TO authenticated USING (public.can_access_company(auth.uid(), company_id));
CREATE INDEX fiscal_reminder_log_tenant_idx ON public.fiscal_reminder_log (tenant_id, created_at DESC);

CREATE TABLE public.fiscal_reminder_cron_secrets (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  token text NOT NULL DEFAULT encode(extensions.gen_random_bytes(32), 'hex'),
  created_at timestamptz NOT NULL DEFAULT now()
);
GRANT ALL ON public.fiscal_reminder_cron_secrets TO service_role;
ALTER TABLE public.fiscal_reminder_cron_secrets ENABLE ROW LEVEL SECURITY;
INSERT INTO public.fiscal_reminder_cron_secrets DEFAULT VALUES;