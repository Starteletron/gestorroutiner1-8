-- Formas de pagamento múltiplas nas despesas do aplicativo e nos lançamentos financeiros.
-- Ex.: uma despesa de R$ 80,00 paga com R$ 30,00 em dinheiro + R$ 50,00 no PIX.
-- forma_pagamento continua guardando a forma principal (primeira da lista) para compatibilidade.

ALTER TABLE public.employee_expenses
  ADD COLUMN IF NOT EXISTS forma_pagamento_detalhe jsonb;

ALTER TABLE public.company_financial_transactions
  ADD COLUMN IF NOT EXISTS forma_pagamento_detalhe jsonb;

COMMENT ON COLUMN public.employee_expenses.forma_pagamento_detalhe IS
  'Lista das formas de pagamento usadas na despesa: [{"method":"dinheiro","amount":30},{"method":"pix","amount":50}]';

COMMENT ON COLUMN public.company_financial_transactions.forma_pagamento_detalhe IS
  'Lista das formas de pagamento usadas no lançamento: [{"method":"dinheiro","amount":30},{"method":"pix","amount":50}]';
