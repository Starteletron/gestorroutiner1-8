ALTER TABLE public.sales
  ADD COLUMN IF NOT EXISTS payment_splits jsonb;

ALTER TABLE public.lavajato_orders
  ADD COLUMN IF NOT EXISTS payment_splits jsonb;

CREATE OR REPLACE FUNCTION public.validate_lavajato_payment_splits()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = public
AS $$
DECLARE
  split jsonb;
  split_sum numeric := 0;
  split_count integer;
  split_value numeric;
BEGIN
  IF NEW.payment_splits IS NULL THEN
    RETURN NEW;
  END IF;

  IF jsonb_typeof(NEW.payment_splits) <> 'array' THEN
    RAISE EXCEPTION 'A divisão do pagamento deve ser uma lista.';
  END IF;

  split_count := jsonb_array_length(NEW.payment_splits);
  IF split_count < 2 OR split_count > 10 THEN
    RAISE EXCEPTION 'O pagamento dividido deve ter entre 2 e 10 partes.';
  END IF;

  FOR split IN SELECT value FROM jsonb_array_elements(NEW.payment_splits)
  LOOP
    IF jsonb_typeof(split) <> 'object'
       OR NOT (split ? 'method')
       OR NOT (split ? 'label')
       OR NOT (split ? 'amount')
       OR NOT (split ? 'revenue_generating') THEN
      RAISE EXCEPTION 'Cada parte do pagamento deve informar forma, nome, valor e classificação de receita.';
    END IF;

    IF length(trim(split->>'method')) = 0 OR length(split->>'method') > 100 THEN
      RAISE EXCEPTION 'Forma de pagamento inválida.';
    END IF;
    IF length(trim(split->>'label')) = 0 OR length(split->>'label') > 120 THEN
      RAISE EXCEPTION 'Nome da forma de pagamento inválido.';
    END IF;
    IF jsonb_typeof(split->'revenue_generating') <> 'boolean' THEN
      RAISE EXCEPTION 'Classificação de receita inválida.';
    END IF;

    BEGIN
      split_value := (split->>'amount')::numeric;
    EXCEPTION WHEN invalid_text_representation OR numeric_value_out_of_range THEN
      RAISE EXCEPTION 'Valor da parte do pagamento inválido.';
    END;

    IF split_value <= 0 OR split_value > 999999999.99 THEN
      RAISE EXCEPTION 'Cada parte do pagamento deve ter valor positivo.';
    END IF;
    split_sum := split_sum + split_value;
  END LOOP;

  IF abs(split_sum - NEW.total) > 0.009 THEN
    RAISE EXCEPTION 'A soma das partes deve ser igual ao total do serviço.';
  END IF;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS validate_sales_payment_splits ON public.sales;
CREATE TRIGGER validate_sales_payment_splits
BEFORE INSERT OR UPDATE OF payment_splits, total ON public.sales
FOR EACH ROW
EXECUTE FUNCTION public.validate_lavajato_payment_splits();

DROP TRIGGER IF EXISTS validate_lavajato_orders_payment_splits ON public.lavajato_orders;
CREATE TRIGGER validate_lavajato_orders_payment_splits
BEFORE INSERT OR UPDATE OF payment_splits, total ON public.lavajato_orders
FOR EACH ROW
EXECUTE FUNCTION public.validate_lavajato_payment_splits();