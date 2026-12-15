-- 1. Remove duplicates keeping only the most recent one
WITH duplicates AS (
    SELECT id,
           ROW_NUMBER() OVER (PARTITION BY company_id, codigo_extrato ORDER BY created_at DESC, id DESC) as rn
    FROM public.company_financial_transactions
    WHERE codigo_extrato IS NOT NULL AND codigo_extrato != ''
)
DELETE FROM public.company_financial_transactions
WHERE id IN (
    SELECT id FROM duplicates WHERE rn > 1
);

-- 2. Drop existing non-unique index if it exists
DROP INDEX IF EXISTS idx_company_financial_transactions_codigo_extrato;

-- 3. Create a unique index to prevent future duplicates
CREATE UNIQUE INDEX idx_company_financial_transactions_codigo_extrato_unique 
ON public.company_financial_transactions (company_id, codigo_extrato)
WHERE (codigo_extrato IS NOT NULL AND codigo_extrato != '');
