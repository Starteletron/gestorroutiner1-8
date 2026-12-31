-- Preenche rh_weekly_payments com as comissões semanais calculadas a partir das
-- lavagens concluídas do Lava-Jato, para a aba "Comissões semanais" do
-- detalhamento da comissão nunca ficar vazia.

CREATE OR REPLACE FUNCTION public.rh_week_start(p_ts timestamptz)
RETURNS date
LANGUAGE sql
IMMUTABLE
AS $$
  SELECT (date_trunc('week', (p_ts AT TIME ZONE 'America/Sao_Paulo')::date))::date;
$$;

-- Recalcula a comissão semanal de um lavador numa semana (segunda a domingo).
CREATE OR REPLACE FUNCTION public.rh_sync_weekly_commission(
  p_company_id uuid,
  p_employee_id uuid,
  p_week_start date
)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_commission numeric := 0;
  v_name text;
  v_key text;
  v_week_end date := p_week_start + 6;
BEGIN
  IF p_company_id IS NULL OR p_employee_id IS NULL OR p_week_start IS NULL THEN
    RETURN;
  END IF;

  SELECT COALESCE(SUM(
           COALESCE(o.washer_commission_amount, 0)
           + COALESCE((
               SELECT SUM(COALESCE(i.executor_commission_amount, 0))
               FROM public.lavajato_order_items i
               WHERE i.order_id = o.id
                 AND i.executor_employee_id = p_employee_id
                 AND i.executor_employee_id IS DISTINCT FROM o.washer_employee_id
             ), 0)
         ), 0),
         MAX(o.washer_name)
    INTO v_commission, v_name
  FROM public.lavajato_orders o
  WHERE o.company_id = p_company_id
    AND o.washer_employee_id = p_employee_id
    AND o.status IN ('aguardando_retirada', 'finalizada')
    AND o.fim_at >= (p_week_start::timestamp AT TIME ZONE 'America/Sao_Paulo')
    AND o.fim_at <  ((p_week_end + 1)::timestamp AT TIME ZONE 'America/Sao_Paulo');

  IF COALESCE(v_commission, 0) <= 0 THEN
    RETURN;
  END IF;

  SELECT COALESCE(NULLIF(e.nome, ''), v_name, 'Lavador')
    INTO v_name
  FROM public.employees e
  WHERE e.id = p_employee_id;

  v_key := 'lavador:' || p_employee_id::text;

  INSERT INTO public.rh_weekly_payments (
    company_id, employee_id, beneficiary_key, beneficiary_name, beneficiary_type,
    week_start, week_end, commission_amount, diaria_days, diaria_amount,
    extra_amount, discount_amount, total_amount, status, updated_at
  )
  VALUES (
    p_company_id, p_employee_id, v_key, COALESCE(v_name, 'Lavador'), 'lavador',
    p_week_start, v_week_end, v_commission, 0, 0,
    0, 0, v_commission, 'pendente', now()
  )
  ON CONFLICT (company_id, beneficiary_key, week_start) DO UPDATE
    SET commission_amount = EXCLUDED.commission_amount,
        total_amount = EXCLUDED.commission_amount
          + COALESCE(public.rh_weekly_payments.diaria_amount, 0)
          + COALESCE(public.rh_weekly_payments.extra_amount, 0)
          - COALESCE(public.rh_weekly_payments.discount_amount, 0),
        beneficiary_name = COALESCE(EXCLUDED.beneficiary_name, public.rh_weekly_payments.beneficiary_name),
        updated_at = now()
    WHERE public.rh_weekly_payments.status = 'pendente';
END;
$$;

-- Gatilho: mantém a comissão semanal sincronizada quando uma lavagem é concluída/alterada.
CREATE OR REPLACE FUNCTION public.rh_weekly_commission_trigger()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF NEW.washer_employee_id IS NOT NULL AND NEW.fim_at IS NOT NULL THEN
    PERFORM public.rh_sync_weekly_commission(
      NEW.company_id,
      NEW.washer_employee_id,
      public.rh_week_start(NEW.fim_at)
    );
  END IF;
  IF TG_OP = 'UPDATE' AND OLD.washer_employee_id IS NOT NULL AND OLD.fim_at IS NOT NULL
     AND (OLD.washer_employee_id IS DISTINCT FROM NEW.washer_employee_id
          OR OLD.fim_at IS DISTINCT FROM NEW.fim_at) THEN
    PERFORM public.rh_sync_weekly_commission(
      OLD.company_id,
      OLD.washer_employee_id,
      public.rh_week_start(OLD.fim_at)
    );
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_rh_weekly_commission ON public.lavajato_orders;
CREATE TRIGGER trg_rh_weekly_commission
AFTER INSERT OR UPDATE OF status, fim_at, washer_employee_id, washer_commission_amount
ON public.lavajato_orders
FOR EACH ROW
EXECUTE FUNCTION public.rh_weekly_commission_trigger();

-- Carga inicial: gera as comissões semanais de todas as lavagens já concluídas.
DO $$
DECLARE
  r record;
BEGIN
  FOR r IN
    SELECT DISTINCT o.company_id, o.washer_employee_id, public.rh_week_start(o.fim_at) AS week_start
    FROM public.lavajato_orders o
    WHERE o.washer_employee_id IS NOT NULL
      AND o.fim_at IS NOT NULL
      AND o.status IN ('aguardando_retirada', 'finalizada')
      AND COALESCE(o.washer_commission_amount, 0) > 0
  LOOP
    PERFORM public.rh_sync_weekly_commission(r.company_id, r.washer_employee_id, r.week_start);
  END LOOP;
END;
$$;
