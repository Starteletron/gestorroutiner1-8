ALTER TABLE public.company_members 
ADD COLUMN IF NOT EXISTS senha_loja TEXT,
ADD COLUMN IF NOT EXISTS categorias_produto_visiveis TEXT[] DEFAULT '{}',
ADD COLUMN IF NOT EXISTS produtos_pos_vendas BOOLEAN DEFAULT true,
ADD COLUMN IF NOT EXISTS produtos_pre_vendas BOOLEAN DEFAULT true,
ADD COLUMN IF NOT EXISTS observacoes_site TEXT;