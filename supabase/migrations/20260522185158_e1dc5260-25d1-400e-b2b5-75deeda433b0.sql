UPDATE public.company_financial_transactions 
SET numero_processo_final = numero_processo 
WHERE numero_processo IS NOT NULL AND numero_processo_final IS NULL;