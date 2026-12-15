ALTER TABLE public.sales DROP CONSTRAINT IF EXISTS sales_payment_method_check;
ALTER TABLE public.sales ADD CONSTRAINT sales_payment_method_check CHECK (payment_method = ANY (ARRAY[
  'dinheiro','pix','cartao_debito','cartao_credito','boleto','financiamento','emprestimo',
  'transferencia','cheque','fiado','crediario','voucher','carteira_digital','outros'
]));

ALTER TABLE public.lavajato_settings
  ADD COLUMN IF NOT EXISTS formas_pagamento jsonb NOT NULL DEFAULT '[
    {"value":"dinheiro","label":"Dinheiro","ativo":true},
    {"value":"pix","label":"PIX","ativo":true},
    {"value":"cartao_debito","label":"Cartão de débito","ativo":true},
    {"value":"cartao_credito","label":"Cartão de crédito","ativo":true},
    {"value":"fiado","label":"Fiado","ativo":true}
  ]'::jsonb;