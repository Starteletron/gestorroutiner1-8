ALTER TABLE public.company_tax_documents
  ADD COLUMN IF NOT EXISTS financial_transaction_id uuid NULL REFERENCES public.company_financial_transactions(id) ON DELETE SET NULL;

ALTER TABLE public.fiscal_pendencies
  ADD COLUMN IF NOT EXISTS financial_transaction_id uuid NULL REFERENCES public.company_financial_transactions(id) ON DELETE SET NULL;

ALTER TABLE public.installment_payments
  ADD COLUMN IF NOT EXISTS financial_transaction_id uuid NULL REFERENCES public.company_financial_transactions(id) ON DELETE SET NULL;

CREATE INDEX IF NOT EXISTS idx_company_tax_documents_financial_transaction
  ON public.company_tax_documents(financial_transaction_id)
  WHERE financial_transaction_id IS NOT NULL;

CREATE INDEX IF NOT EXISTS idx_fiscal_pendencies_financial_transaction
  ON public.fiscal_pendencies(financial_transaction_id)
  WHERE financial_transaction_id IS NOT NULL;

CREATE INDEX IF NOT EXISTS idx_installment_payments_financial_transaction
  ON public.installment_payments(financial_transaction_id)
  WHERE financial_transaction_id IS NOT NULL;

CREATE OR REPLACE FUNCTION public.validate_tax_payment_financial_link()
RETURNS trigger
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = public
AS $$
DECLARE
  linked_company_id uuid;
  expected_company_id uuid;
BEGIN
  IF NEW.financial_transaction_id IS NULL THEN
    RETURN NEW;
  END IF;

  SELECT company_id INTO linked_company_id
  FROM public.company_financial_transactions
  WHERE id = NEW.financial_transaction_id;

  IF TG_TABLE_NAME = 'installment_payments' THEN
    SELECT company_id INTO expected_company_id
    FROM public.company_installments
    WHERE id = NEW.installment_id;
  ELSE
    expected_company_id := NEW.company_id;
  END IF;

  IF linked_company_id IS NULL OR expected_company_id IS NULL OR linked_company_id <> expected_company_id THEN
    RAISE EXCEPTION 'O lançamento financeiro deve pertencer à mesma empresa do pagamento.';
  END IF;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_validate_tax_document_financial_link ON public.company_tax_documents;
CREATE TRIGGER trg_validate_tax_document_financial_link
BEFORE INSERT OR UPDATE OF financial_transaction_id, company_id
ON public.company_tax_documents
FOR EACH ROW EXECUTE FUNCTION public.validate_tax_payment_financial_link();

DROP TRIGGER IF EXISTS trg_validate_fiscal_pendency_financial_link ON public.fiscal_pendencies;
CREATE TRIGGER trg_validate_fiscal_pendency_financial_link
BEFORE INSERT OR UPDATE OF financial_transaction_id, company_id
ON public.fiscal_pendencies
FOR EACH ROW EXECUTE FUNCTION public.validate_tax_payment_financial_link();

DROP TRIGGER IF EXISTS trg_validate_installment_payment_financial_link ON public.installment_payments;
CREATE TRIGGER trg_validate_installment_payment_financial_link
BEFORE INSERT OR UPDATE OF financial_transaction_id, installment_id
ON public.installment_payments
FOR EACH ROW EXECUTE FUNCTION public.validate_tax_payment_financial_link();