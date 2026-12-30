-- Expedições com múltiplas notas fiscais e expedição parcial
-- Permite vincular mais de uma NF a uma mesma expedição e registrar
-- quantidades parciais (ex.: nota com 10 itens, expedir apenas 5).

ALTER TABLE public.warehouse_expeditions
  ADD COLUMN IF NOT EXISTS notas_fiscais jsonb NOT NULL DEFAULT '[]'::jsonb,
  ADD COLUMN IF NOT EXISTS expedicao_parcial boolean NOT NULL DEFAULT false;

ALTER TABLE public.warehouse_expedition_items
  ADD COLUMN IF NOT EXISTS nota_numero text,
  ADD COLUMN IF NOT EXISTS nota_qty_original integer;

ALTER TABLE public.warehouse_expedition_unlinked_items
  ADD COLUMN IF NOT EXISTS nota_numero text,
  ADD COLUMN IF NOT EXISTS nota_qty_original numeric;

COMMENT ON COLUMN public.warehouse_expeditions.notas_fiscais IS 'Lista de notas fiscais importadas (numero, serie, chave, valor, dataEmissao, arquivo)';
COMMENT ON COLUMN public.warehouse_expeditions.expedicao_parcial IS 'true quando a expedição usa mais de uma NF ou quantidade menor que a da nota';
COMMENT ON COLUMN public.warehouse_expedition_items.nota_numero IS 'Número da nota fiscal de origem do item';
COMMENT ON COLUMN public.warehouse_expedition_items.nota_qty_original IS 'Quantidade original do item na nota fiscal (para detectar expedição parcial)';
