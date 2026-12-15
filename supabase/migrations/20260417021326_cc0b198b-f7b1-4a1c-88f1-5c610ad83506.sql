CREATE OR REPLACE FUNCTION public.update_investment_balance()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $function$
DECLARE
  v_inv_id uuid;
  v_saldo_inicial numeric;
  v_novo_saldo numeric;
  v_last_ajuste_data date;
  v_last_ajuste_valor numeric;
BEGIN
  IF TG_OP = 'INSERT' THEN
    IF NEW.tipo = 'aporte' THEN
      UPDATE public.company_investments SET saldo_atual = COALESCE(saldo_atual,0) + ABS(NEW.valor), updated_at = now() WHERE id = NEW.investment_id;
    ELSIF NEW.tipo = 'rendimento' THEN
      UPDATE public.company_investments SET saldo_atual = COALESCE(saldo_atual,0) + NEW.valor, updated_at = now() WHERE id = NEW.investment_id;
    ELSIF NEW.tipo = 'resgate' THEN
      UPDATE public.company_investments SET saldo_atual = COALESCE(saldo_atual,0) - ABS(NEW.valor), updated_at = now() WHERE id = NEW.investment_id;
    ELSIF NEW.tipo = 'ajuste' THEN
      UPDATE public.company_investments SET saldo_atual = NEW.valor, updated_at = now() WHERE id = NEW.investment_id;
    END IF;
    RETURN NEW;

  ELSIF TG_OP = 'DELETE' THEN
    v_inv_id := OLD.investment_id;

    SELECT data_movimento, valor
      INTO v_last_ajuste_data, v_last_ajuste_valor
      FROM public.company_investment_movements
     WHERE investment_id = v_inv_id
       AND tipo = 'ajuste'
       AND id <> OLD.id
     ORDER BY data_movimento DESC, created_at DESC
     LIMIT 1;

    IF v_last_ajuste_data IS NOT NULL THEN
      SELECT v_last_ajuste_valor
             + COALESCE(SUM(CASE WHEN tipo = 'aporte' THEN ABS(valor)
                                 WHEN tipo = 'rendimento' THEN valor
                                 WHEN tipo = 'resgate' THEN -ABS(valor)
                                 ELSE 0 END), 0)
        INTO v_novo_saldo
        FROM public.company_investment_movements
       WHERE investment_id = v_inv_id
         AND id <> OLD.id
         AND data_movimento > v_last_ajuste_data;
    ELSE
      SELECT COALESCE(saldo_inicial, 0) INTO v_saldo_inicial
        FROM public.company_investments WHERE id = v_inv_id;
      SELECT v_saldo_inicial
             + COALESCE(SUM(CASE WHEN tipo = 'aporte' THEN ABS(valor)
                                 WHEN tipo = 'rendimento' THEN valor
                                 WHEN tipo = 'resgate' THEN -ABS(valor)
                                 ELSE 0 END), 0)
        INTO v_novo_saldo
        FROM public.company_investment_movements
       WHERE investment_id = v_inv_id
         AND id <> OLD.id;
    END IF;

    UPDATE public.company_investments
       SET saldo_atual = COALESCE(v_novo_saldo, 0), updated_at = now()
     WHERE id = v_inv_id;

    RETURN OLD;
  END IF;

  RETURN COALESCE(NEW, OLD);
END;
$function$;