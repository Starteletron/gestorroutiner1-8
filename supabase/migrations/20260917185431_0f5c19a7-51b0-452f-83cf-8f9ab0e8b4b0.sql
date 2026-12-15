ALTER TABLE public.employee_expenses
  ADD COLUMN IF NOT EXISTS forma_pagamento text;

ALTER TABLE public.company_financial_transactions
  ADD COLUMN IF NOT EXISTS forma_pagamento text;