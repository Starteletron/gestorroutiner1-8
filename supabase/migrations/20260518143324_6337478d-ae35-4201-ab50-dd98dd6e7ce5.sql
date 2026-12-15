CREATE OR REPLACE FUNCTION public.sync_financial_transaction_competencia()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = public
AS $$
BEGIN
  IF NEW.data_vencimento IS NOT NULL THEN
    NEW.competencia := to_char(NEW.data_vencimento, 'YYYY-MM');
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_sync_cft_competencia ON public.company_financial_transactions;

CREATE TRIGGER trg_sync_cft_competencia
BEFORE INSERT OR UPDATE OF data_vencimento, competencia ON public.company_financial_transactions
FOR EACH ROW
EXECUTE FUNCTION public.sync_financial_transaction_competencia();

UPDATE public.company_financial_transactions
SET competencia = to_char(data_vencimento, 'YYYY-MM')
WHERE data_vencimento IS NOT NULL
  AND competencia IS DISTINCT FROM to_char(data_vencimento, 'YYYY-MM');