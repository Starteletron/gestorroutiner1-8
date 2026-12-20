-- Notificações automáticas de vencimento de certificados digitais (e-mail + WhatsApp)
-- Tabelas: configurações por escritório, destinatários extras, configuração por empresa e histórico de envios.

CREATE TABLE IF NOT EXISTS public.certificate_notification_settings (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL UNIQUE REFERENCES public.tenants(id) ON DELETE CASCADE,
  enabled boolean NOT NULL DEFAULT true,
  email_enabled boolean NOT NULL DEFAULT true,
  whatsapp_enabled boolean NOT NULL DEFAULT true,
  send_hour integer NOT NULL DEFAULT 8 CHECK (send_hour >= 0 AND send_hour <= 23),
  timezone text NOT NULL DEFAULT 'America/Sao_Paulo',
  stages integer[] NOT NULL DEFAULT ARRAY[20, 10, 5, 4, 3, 2, 1, 0, -1],
  notify_rt_principal boolean NOT NULL DEFAULT true,
  notify_rt_secundarios boolean NOT NULL DEFAULT true,
  notify_colaborador boolean NOT NULL DEFAULT true,
  notify_admin boolean NOT NULL DEFAULT true,
  notify_outros boolean NOT NULL DEFAULT false,
  templates jsonb NOT NULL DEFAULT '{}'::jsonb,
  last_run_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.certificate_notification_recipients (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE,
  company_id uuid REFERENCES public.companies(id) ON DELETE CASCADE,
  name text NOT NULL,
  email text,
  phone text,
  kind text NOT NULL DEFAULT 'outro',
  channels text[] NOT NULL DEFAULT ARRAY['email', 'whatsapp'],
  active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.certificate_notification_company_settings (
  company_id uuid PRIMARY KEY REFERENCES public.companies(id) ON DELETE CASCADE,
  tenant_id uuid NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE,
  alerts_enabled boolean NOT NULL DEFAULT true,
  email_enabled boolean NOT NULL DEFAULT true,
  whatsapp_enabled boolean NOT NULL DEFAULT true,
  notes text,
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.certificate_notification_log (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid,
  company_id uuid REFERENCES public.companies(id) ON DELETE CASCADE,
  certificate_valid_until date,
  certificate_type text,
  stage_days integer NOT NULL,
  channel text NOT NULL CHECK (channel IN ('email', 'whatsapp')),
  recipient_kind text,
  recipient_name text,
  recipient_email text,
  recipient_phone text,
  status text NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'sent', 'delivered', 'failed', 'cancelled', 'skipped')),
  provider_message_id text,
  error text,
  idempotency_key text NOT NULL UNIQUE,
  trigger_source text NOT NULL DEFAULT 'cron',
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_cert_notif_log_tenant_created ON public.certificate_notification_log (tenant_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_cert_notif_log_company ON public.certificate_notification_log (company_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_cert_notif_log_status ON public.certificate_notification_log (status);
CREATE INDEX IF NOT EXISTS idx_cert_notif_recipients_tenant ON public.certificate_notification_recipients (tenant_id, active);

-- updated_at automático
CREATE OR REPLACE FUNCTION public.touch_certificate_notification_updated_at()
RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  NEW.updated_at = now();
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_cert_notif_settings_updated ON public.certificate_notification_settings;
CREATE TRIGGER trg_cert_notif_settings_updated BEFORE UPDATE ON public.certificate_notification_settings
  FOR EACH ROW EXECUTE FUNCTION public.touch_certificate_notification_updated_at();

DROP TRIGGER IF EXISTS trg_cert_notif_recipients_updated ON public.certificate_notification_recipients;
CREATE TRIGGER trg_cert_notif_recipients_updated BEFORE UPDATE ON public.certificate_notification_recipients
  FOR EACH ROW EXECUTE FUNCTION public.touch_certificate_notification_updated_at();

DROP TRIGGER IF EXISTS trg_cert_notif_company_updated ON public.certificate_notification_company_settings;
CREATE TRIGGER trg_cert_notif_company_updated BEFORE UPDATE ON public.certificate_notification_company_settings
  FOR EACH ROW EXECUTE FUNCTION public.touch_certificate_notification_updated_at();

DROP TRIGGER IF EXISTS trg_cert_notif_log_updated ON public.certificate_notification_log;
CREATE TRIGGER trg_cert_notif_log_updated BEFORE UPDATE ON public.certificate_notification_log
  FOR EACH ROW EXECUTE FUNCTION public.touch_certificate_notification_updated_at();

-- Renovação/substituição do certificado: cancela alertas pendentes do certificado anterior.
-- O histórico é preservado; a nova validade gera nova programação (a chave de idempotência inclui a validade).
CREATE OR REPLACE FUNCTION public.cancel_certificate_notifications_on_change()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF (OLD.certificado_digital_vencimento IS DISTINCT FROM NEW.certificado_digital_vencimento)
     OR (OLD.certificado_digital_tipo IS DISTINCT FROM NEW.certificado_digital_tipo)
     OR (OLD.certificate_valid_until IS DISTINCT FROM NEW.certificate_valid_until)
     OR (OLD.certificate_type IS DISTINCT FROM NEW.certificate_type) THEN
    UPDATE public.certificate_notification_log
       SET status = 'cancelled',
           error = COALESCE(error, 'Certificado renovado ou substituído'),
           updated_at = now()
     WHERE company_id = NEW.id
       AND status = 'pending';
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_cancel_cert_notifications ON public.companies;
CREATE TRIGGER trg_cancel_cert_notifications AFTER UPDATE ON public.companies
  FOR EACH ROW EXECUTE FUNCTION public.cancel_certificate_notifications_on_change();

-- RLS
ALTER TABLE public.certificate_notification_settings ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.certificate_notification_recipients ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.certificate_notification_company_settings ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.certificate_notification_log ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "cert_notif_settings_select" ON public.certificate_notification_settings;
CREATE POLICY "cert_notif_settings_select" ON public.certificate_notification_settings
  FOR SELECT TO authenticated
  USING (public.is_super_admin(auth.uid()) OR (public.is_internal_user(auth.uid()) AND tenant_id = public.get_user_tenant_id(auth.uid())));

DROP POLICY IF EXISTS "cert_notif_settings_manage" ON public.certificate_notification_settings;
CREATE POLICY "cert_notif_settings_manage" ON public.certificate_notification_settings
  FOR ALL TO authenticated
  USING (public.is_super_admin(auth.uid()) OR (public.is_admin(auth.uid()) AND tenant_id = public.get_user_tenant_id(auth.uid())))
  WITH CHECK (public.is_super_admin(auth.uid()) OR (public.is_admin(auth.uid()) AND tenant_id = public.get_user_tenant_id(auth.uid())));

DROP POLICY IF EXISTS "cert_notif_recipients_select" ON public.certificate_notification_recipients;
CREATE POLICY "cert_notif_recipients_select" ON public.certificate_notification_recipients
  FOR SELECT TO authenticated
  USING (public.is_super_admin(auth.uid()) OR (public.is_internal_user(auth.uid()) AND tenant_id = public.get_user_tenant_id(auth.uid())));

DROP POLICY IF EXISTS "cert_notif_recipients_manage" ON public.certificate_notification_recipients;
CREATE POLICY "cert_notif_recipients_manage" ON public.certificate_notification_recipients
  FOR ALL TO authenticated
  USING (public.is_super_admin(auth.uid()) OR (public.is_admin(auth.uid()) AND tenant_id = public.get_user_tenant_id(auth.uid())))
  WITH CHECK (public.is_super_admin(auth.uid()) OR (public.is_admin(auth.uid()) AND tenant_id = public.get_user_tenant_id(auth.uid())));

DROP POLICY IF EXISTS "cert_notif_company_select" ON public.certificate_notification_company_settings;
CREATE POLICY "cert_notif_company_select" ON public.certificate_notification_company_settings
  FOR SELECT TO authenticated
  USING (public.is_super_admin(auth.uid()) OR (public.is_internal_user(auth.uid()) AND tenant_id = public.get_user_tenant_id(auth.uid())) OR public.is_responsible_for_company(auth.uid(), company_id));

DROP POLICY IF EXISTS "cert_notif_company_manage" ON public.certificate_notification_company_settings;
CREATE POLICY "cert_notif_company_manage" ON public.certificate_notification_company_settings
  FOR ALL TO authenticated
  USING (public.is_super_admin(auth.uid()) OR (public.is_admin(auth.uid()) AND tenant_id = public.get_user_tenant_id(auth.uid())))
  WITH CHECK (public.is_super_admin(auth.uid()) OR (public.is_admin(auth.uid()) AND tenant_id = public.get_user_tenant_id(auth.uid())));

DROP POLICY IF EXISTS "cert_notif_log_select" ON public.certificate_notification_log;
CREATE POLICY "cert_notif_log_select" ON public.certificate_notification_log
  FOR SELECT TO authenticated
  USING (
    public.is_super_admin(auth.uid())
    OR (public.is_internal_user(auth.uid()) AND tenant_id = public.get_user_tenant_id(auth.uid()))
    OR (company_id IS NOT NULL AND public.is_responsible_for_company(auth.uid(), company_id))
  );

DROP POLICY IF EXISTS "cert_notif_log_manage" ON public.certificate_notification_log;
CREATE POLICY "cert_notif_log_manage" ON public.certificate_notification_log
  FOR ALL TO authenticated
  USING (public.is_super_admin(auth.uid()) OR (public.is_admin(auth.uid()) AND tenant_id = public.get_user_tenant_id(auth.uid())))
  WITH CHECK (public.is_super_admin(auth.uid()) OR (public.is_admin(auth.uid()) AND tenant_id = public.get_user_tenant_id(auth.uid())));

-- Permissões
GRANT SELECT, INSERT, UPDATE, DELETE ON public.certificate_notification_settings TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.certificate_notification_recipients TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.certificate_notification_company_settings TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.certificate_notification_log TO authenticated;
GRANT ALL ON public.certificate_notification_settings TO service_role;
GRANT ALL ON public.certificate_notification_recipients TO service_role;
GRANT ALL ON public.certificate_notification_company_settings TO service_role;
GRANT ALL ON public.certificate_notification_log TO service_role;

-- Configuração padrão para os escritórios existentes (prazos do pedido: 20,10,5,4,3,2,1,0,-1)
INSERT INTO public.certificate_notification_settings (tenant_id)
SELECT id FROM public.tenants
ON CONFLICT (tenant_id) DO NOTHING;

-- Rotina diária: verifica a cada hora e envia no horário configurado por escritório (send_hour).
DO $cron$
BEGIN
  IF EXISTS (SELECT 1 FROM cron.job WHERE jobname = 'certificate-due-notifications-hourly') THEN
    PERFORM cron.unschedule('certificate-due-notifications-hourly');
  END IF;
  PERFORM cron.schedule(
    'certificate-due-notifications-hourly',
    '7 * * * *',
    $cmd$
    SELECT net.http_post(
      url := 'https://hgecpyjmoqrwmrnoqznt.supabase.co/functions/v1/certificate-due-notifications',
      headers := jsonb_build_object(
        'Content-Type', 'application/json',
        'apikey', 'sb_publishable_3bozADgsbbaW8EDiNwIDJw_VcswvD0K',
        'x-cron-token', (SELECT token FROM public.fiscal_reminder_cron_secrets LIMIT 1)
      ),
      body := '{"mode":"cron"}'::jsonb
    ) AS request_id;
    $cmd$
  );
END
$cron$;
