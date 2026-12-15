ALTER TABLE public.pdv_customers 
ADD COLUMN IF NOT EXISTS produtos_pos_vendas BOOLEAN DEFAULT true,
ADD COLUMN IF NOT EXISTS produtos_pre_vendas BOOLEAN DEFAULT true,
ADD COLUMN IF NOT EXISTS observacoes_site TEXT;