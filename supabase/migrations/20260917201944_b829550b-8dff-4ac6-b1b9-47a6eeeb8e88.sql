CREATE OR REPLACE FUNCTION public.validate_financial_transaction_company()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  source_company_id uuid;
BEGIN
  IF NEW.reference_id IS NULL OR NEW.reference_type IS NULL THEN
    RETURN NEW;
  END IF;

  CASE NEW.reference_type
    WHEN 'sale' THEN
      SELECT company_id INTO source_company_id
      FROM public.sales
      WHERE id = NEW.reference_id;
    WHEN 'sale_payment' THEN
      SELECT company_id INTO source_company_id
      FROM public.sale_receivable_payments
      WHERE id = NEW.reference_id;
    WHEN 'employee_expense' THEN
      SELECT company_id INTO source_company_id
      FROM public.employee_expenses
      WHERE id = NEW.reference_id;
    WHEN 'fixed_expense' THEN
      SELECT company_id INTO source_company_id
      FROM public.company_fixed_expenses
      WHERE id = NEW.reference_id;
    WHEN 'purchase' THEN
      SELECT company_id INTO source_company_id
      FROM public.purchases
      WHERE id = NEW.reference_id;
    ELSE
      RETURN NEW;
  END CASE;

  IF source_company_id IS NULL THEN
    RAISE EXCEPTION 'O registro de origem do lançamento financeiro não foi encontrado.'
      USING ERRCODE = '23503';
  END IF;

  IF NEW.company_id IS DISTINCT FROM source_company_id THEN
    RAISE EXCEPTION 'A empresa do lançamento financeiro deve ser a mesma empresa do registro de origem.'
      USING ERRCODE = '23514';
  END IF;

  RETURN NEW;
END;
$$;

REVOKE ALL ON FUNCTION public.validate_financial_transaction_company() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.validate_financial_transaction_company() TO authenticated;
GRANT EXECUTE ON FUNCTION public.validate_financial_transaction_company() TO service_role;

CREATE TRIGGER validate_financial_transaction_company_trigger
BEFORE INSERT OR UPDATE OF company_id, reference_id, reference_type
ON public.company_financial_transactions
FOR EACH ROW
EXECUTE FUNCTION public.validate_financial_transaction_company();

CREATE OR REPLACE FUNCTION public.validate_sale_receivable_payment_company()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  sale_company_id uuid;
BEGIN
  SELECT company_id INTO sale_company_id
  FROM public.sales
  WHERE id = NEW.sale_id;

  IF sale_company_id IS NULL THEN
    RAISE EXCEPTION 'A venda do recebimento não foi encontrada.'
      USING ERRCODE = '23503';
  END IF;

  IF NEW.company_id IS DISTINCT FROM sale_company_id THEN
    RAISE EXCEPTION 'A empresa do recebimento deve ser a mesma empresa da venda.'
      USING ERRCODE = '23514';
  END IF;

  RETURN NEW;
END;
$$;

REVOKE ALL ON FUNCTION public.validate_sale_receivable_payment_company() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.validate_sale_receivable_payment_company() TO authenticated;
GRANT EXECUTE ON FUNCTION public.validate_sale_receivable_payment_company() TO service_role;

CREATE TRIGGER validate_sale_receivable_payment_company_trigger
BEFORE INSERT OR UPDATE OF company_id, sale_id
ON public.sale_receivable_payments
FOR EACH ROW
EXECUTE FUNCTION public.validate_sale_receivable_payment_company();