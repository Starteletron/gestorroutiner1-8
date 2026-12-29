-- Garante as colunas de pagamento dividido usadas pelo financeiro e pelas despesas de colaborador.
-- A migração anterior (20270116000000_expense_payment_splits.sql) não chegou a ser aplicada
-- porque o Supabase estava desconectado; este arquivo é idempotente e pode rodar de novo sem risco.
ALTER TABLE public.employee_expenses
  ADD COLUMN IF NOT EXISTS forma_pagamento_detalhe jsonb;

ALTER TABLE public.company_financial_transactions
  ADD COLUMN IF NOT EXISTS forma_pagamento_detalhe jsonb;

COMMENT ON COLUMN public.employee_expenses.forma_pagamento_detalhe IS
  'Partes do pagamento dividido: [{"method":"pix","amount":50}]';

COMMENT ON COLUMN public.company_financial_transactions.forma_pagamento_detalhe IS
  'Partes do pagamento dividido: [{"method":"pix","amount":50}]';
