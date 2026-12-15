ALTER TABLE public.company_financial_transactions
  DROP CONSTRAINT IF EXISTS company_financial_transactions_origem_check;

ALTER TABLE public.company_financial_transactions
  ADD CONSTRAINT company_financial_transactions_origem_check
  CHECK (origem::text = ANY (ARRAY[
    'manual','imposto','parcelamento','despesa_fixa','extrato','fiscal_nfe','fiscal_nfce',
    'fiscal_extrato','fiscal_nfe_imobilizado','fiscal_nfe_comercializacao','folha_pagamento',
    'despesa_funcionario','prestacao_contas','adiantamento','complemento_adiantamento',
    'nfse_cliente','site','bonificacao','expedicao_venda','expedicao_pagamento','compra_nf',
    'venda_servico','venda'
  ]));