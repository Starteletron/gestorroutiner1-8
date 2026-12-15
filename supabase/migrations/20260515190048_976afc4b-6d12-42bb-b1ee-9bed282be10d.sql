-- Adicionar coluna numero_processo à tabela company_financial_transactions
ALTER TABLE public.company_financial_transactions 
ADD COLUMN numero_processo TEXT;

-- Adicionar comentário para descrever a coluna
COMMENT ON COLUMN public.company_financial_transactions.numero_processo IS 'Número do processo associado ao lançamento financeiro.';
