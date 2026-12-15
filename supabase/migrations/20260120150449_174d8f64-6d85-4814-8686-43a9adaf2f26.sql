-- Update origem check constraint to include new purchase types
ALTER TABLE company_financial_transactions 
DROP CONSTRAINT company_financial_transactions_origem_check;

ALTER TABLE company_financial_transactions 
ADD CONSTRAINT company_financial_transactions_origem_check 
CHECK (origem IN ('manual', 'imposto', 'parcelamento', 'despesa_fixa', 'extrato', 'fiscal_nfe', 'fiscal_nfce', 'fiscal_extrato', 'fiscal_nfe_imobilizado', 'fiscal_nfe_comercializacao'));