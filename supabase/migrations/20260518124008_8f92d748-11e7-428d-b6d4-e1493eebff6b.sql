-- Criar o enum para o status da nota se não existir
DO $$ 
BEGIN
    IF NOT EXISTS (SELECT 1 FROM pg_type WHERE typname = 'nota_fiscal_status') THEN
        CREATE TYPE public.nota_fiscal_status AS ENUM ('normal', 'inutilizada', 'cancelada');
    END IF;
END $$;

-- Adicionar a coluna à tabela de transações
ALTER TABLE public.company_financial_transactions 
ADD COLUMN IF NOT EXISTS nota_status public.nota_fiscal_status DEFAULT 'normal';

-- Comentário para documentação
COMMENT ON COLUMN public.company_financial_transactions.nota_status IS 'Status fiscal da nota: normal, inutilizada ou cancelada. Notas inutilizadas ou canceladas não devem afetar o faturamento.';
