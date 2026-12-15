REVOKE ALL ON FUNCTION public.validate_financial_transaction_company() FROM PUBLIC;
REVOKE ALL ON FUNCTION public.validate_financial_transaction_company() FROM anon;
REVOKE ALL ON FUNCTION public.validate_financial_transaction_company() FROM authenticated;
GRANT EXECUTE ON FUNCTION public.validate_financial_transaction_company() TO service_role;

REVOKE ALL ON FUNCTION public.validate_sale_receivable_payment_company() FROM PUBLIC;
REVOKE ALL ON FUNCTION public.validate_sale_receivable_payment_company() FROM anon;
REVOKE ALL ON FUNCTION public.validate_sale_receivable_payment_company() FROM authenticated;
GRANT EXECUTE ON FUNCTION public.validate_sale_receivable_payment_company() TO service_role;