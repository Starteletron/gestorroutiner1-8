-- Add approval tracking columns to pdv_deliveries
ALTER TABLE public.pdv_deliveries 
  ADD COLUMN IF NOT EXISTS pesquisa_aprovada_por UUID,
  ADD COLUMN IF NOT EXISTS pesquisa_aprovada_em TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS pagamento_confirmado_por UUID,
  ADD COLUMN IF NOT EXISTS pagamento_confirmado_em TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS saida_confirmada_por UUID,
  ADD COLUMN IF NOT EXISTS saida_confirmada_em TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS entrega_confirmada_por UUID,
  ADD COLUMN IF NOT EXISTS entrega_confirmada_em TIMESTAMPTZ;

-- Update the status default to 'venda' for new deliveries
-- Add a new status 'pesquisa_aprovada' for financing flow
-- Status flow: venda → (pesquisa_aprovada) → pendente → a_caminho → entregue