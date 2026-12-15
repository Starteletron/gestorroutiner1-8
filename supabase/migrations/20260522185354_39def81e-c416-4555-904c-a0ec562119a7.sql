-- Limpar os valores que foram copiados para a coluna final, mantendo-os apenas na inicial
UPDATE public.company_financial_transactions 
SET numero_processo_final = NULL 
WHERE numero_processo_final = numero_processo;