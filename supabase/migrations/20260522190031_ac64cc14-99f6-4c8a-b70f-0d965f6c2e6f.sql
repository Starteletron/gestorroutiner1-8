-- Alterar a coluna numero_processo_final para ser um array de texto
-- Primeiro, convertemos os valores existentes para um array com um único elemento (se não for nulo)
ALTER TABLE public.company_financial_transactions 
ALTER COLUMN numero_processo_final TYPE text[] 
USING 
  CASE 
    WHEN numero_processo_final IS NULL THEN NULL 
    ELSE ARRAY[numero_processo_final] 
  END;

-- Adicionar um comentário para documentar o campo
COMMENT ON COLUMN public.company_financial_transactions.numero_processo_final IS 'Lista de números de processos finais vinculados à prestação de contas.';