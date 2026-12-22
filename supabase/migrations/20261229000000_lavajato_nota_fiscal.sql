-- Colunas de nota fiscal nas ordens do Lava-Jato (emissão de NFS-e pelo Kanban de Pedidos)
ALTER TABLE public.lavajato_orders ADD COLUMN IF NOT EXISTS nota_fiscal_numero text;
ALTER TABLE public.lavajato_orders ADD COLUMN IF NOT EXISTS nota_fiscal_url text;
ALTER TABLE public.lavajato_orders ADD COLUMN IF NOT EXISTS nota_fiscal_chave text;
ALTER TABLE public.lavajato_orders ADD COLUMN IF NOT EXISTS nota_fiscal_emitida_em timestamptz;
