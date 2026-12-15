-- Update the check constraint to include 'prestacao_contas', 'adiantamento', and 'complemento_adiantamento'
ALTER TABLE public.company_financial_transactions 
DROP CONSTRAINT company_financial_transactions_origem_check;

ALTER TABLE public.company_financial_transactions 
ADD CONSTRAINT company_financial_transactions_origem_check 
CHECK (origem = ANY (ARRAY[
  'manual'::text, 
  'imposto'::text, 
  'parcelamento'::text, 
  'despesa_fixa'::text, 
  'extrato'::text, 
  'fiscal_nfe'::text, 
  'fiscal_nfce'::text, 
  'fiscal_extrato'::text, 
  'fiscal_nfe_imobilizado'::text, 
  'fiscal_nfe_comercializacao'::text, 
  'folha_pagamento'::text, 
  'despesa_funcionario'::text,
  'prestacao_contas'::text,
  'adiantamento'::text,
  'complemento_adiantamento'::text,
  'nfse_cliente'::text,
  'site'::text,
  'bonificacao'::text
]));