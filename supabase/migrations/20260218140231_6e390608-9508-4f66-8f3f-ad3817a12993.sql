-- Add modulos_cliente column to company_members
-- This stores which client portal modules each member can access
-- NULL means all modules (for backwards compatibility with existing members)
ALTER TABLE public.company_members 
ADD COLUMN modulos_cliente text[] DEFAULT NULL;

-- Add a comment for documentation
COMMENT ON COLUMN public.company_members.modulos_cliente IS 'Array of client portal modules this member can access. NULL = all modules (admin/legacy). Options: financeiro, impostos, declaracoes, documentos, solicitacoes, processos, pdv, cadastro';
