CREATE UNIQUE INDEX IF NOT EXISTS company_financial_transactions_employee_expense_reference_uidx
ON public.company_financial_transactions (company_id, reference_type, reference_id)
WHERE reference_type = 'employee_expense' AND reference_id IS NOT NULL;