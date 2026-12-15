CREATE OR REPLACE FUNCTION public.update_investment_balance()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $function$
BEGIN
  IF TG_OP = 'INSERT' THEN
    IF NEW.tipo = 'aporte' THEN
      UPDATE public.company_investments SET saldo_atual = saldo_atual + ABS(NEW.valor), updated_at = now() WHERE id = NEW.investment_id;
    ELSIF NEW.tipo = 'rendimento' THEN
      UPDATE public.company_investments SET saldo_atual = saldo_atual + NEW.valor, updated_at = now() WHERE id = NEW.investment_id;
    ELSIF NEW.tipo = 'resgate' THEN
      UPDATE public.company_investments SET saldo_atual = saldo_atual - ABS(NEW.valor), updated_at = now() WHERE id = NEW.investment_id;
    ELSIF NEW.tipo = 'ajuste' THEN
      UPDATE public.company_investments SET saldo_atual = NEW.valor, updated_at = now() WHERE id = NEW.investment_id;
    END IF;
  ELSIF TG_OP = 'DELETE' THEN
    IF OLD.tipo = 'aporte' THEN
      UPDATE public.company_investments SET saldo_atual = saldo_atual - ABS(OLD.valor), updated_at = now() WHERE id = OLD.investment_id;
    ELSIF OLD.tipo = 'rendimento' THEN
      UPDATE public.company_investments SET saldo_atual = saldo_atual - OLD.valor, updated_at = now() WHERE id = OLD.investment_id;
    ELSIF OLD.tipo = 'resgate' THEN
      UPDATE public.company_investments SET saldo_atual = saldo_atual + ABS(OLD.valor), updated_at = now() WHERE id = OLD.investment_id;
    ELSIF OLD.tipo = 'ajuste' THEN
      UPDATE public.company_investments SET saldo_atual = saldo_atual - OLD.valor, updated_at = now() WHERE id = OLD.investment_id;
    END IF;
  END IF;
  RETURN COALESCE(NEW, OLD);
END;
$function$;