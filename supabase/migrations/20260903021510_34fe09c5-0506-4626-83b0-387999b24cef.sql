ALTER TABLE public.sale_items
  ADD COLUMN IF NOT EXISTS service_catalog_id UUID REFERENCES public.service_catalog(id) ON DELETE SET NULL;

CREATE INDEX IF NOT EXISTS idx_sale_items_service_catalog_id ON public.sale_items(service_catalog_id);

ALTER TABLE public.sales
  ADD COLUMN IF NOT EXISTS is_service_sale BOOLEAN NOT NULL DEFAULT false;

UPDATE public.sales SET is_service_sale = true WHERE tipo_venda = 'lava-jato' AND is_service_sale = false;

ALTER TABLE public.company_financial_transactions
  DROP CONSTRAINT IF EXISTS company_financial_transactions_origem_check;

ALTER TABLE public.company_financial_transactions
  ADD CONSTRAINT company_financial_transactions_origem_check CHECK (
    origem::text = ANY (ARRAY[
      'manual','imposto','parcelamento','despesa_fixa','extrato','fiscal_nfe','fiscal_nfce',
      'fiscal_extrato','fiscal_nfe_imobilizado','fiscal_nfe_comercializacao','folha_pagamento',
      'despesa_funcionario','prestacao_contas','adiantamento','complemento_adiantamento',
      'nfse_cliente','site','bonificacao','expedicao_venda','expedicao_pagamento','compra_nf',
      'venda_servico'
    ])
  );