CREATE EXTENSION IF NOT EXISTS pg_cron;
CREATE EXTENSION IF NOT EXISTS pg_net;
SELECT cron.unschedule('fiscal-due-reminders-daily') WHERE EXISTS (SELECT 1 FROM cron.job WHERE jobname = 'fiscal-due-reminders-daily');
SELECT cron.schedule(
  'fiscal-due-reminders-daily',
  '0 11 * * *',
  $$
  SELECT net.http_post(
    url := 'https://hgecpyjmoqrwmrnoqznt.supabase.co/functions/v1/fiscal-due-reminders',
    headers := jsonb_build_object('Content-Type','application/json','x-cron-token',(SELECT token FROM public.fiscal_reminder_cron_secrets LIMIT 1)),
    body := '{"mode":"cron"}'::jsonb
  );
  $$
);