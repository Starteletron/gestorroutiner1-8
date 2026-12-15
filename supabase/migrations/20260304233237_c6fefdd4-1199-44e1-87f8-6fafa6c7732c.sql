-- Add movement condition to rules (entrada/saida filter)
ALTER TABLE public.company_categorization_rules 
ADD COLUMN condicao_movimento text NOT NULL DEFAULT 'qualquer';

-- Add natureza_contabil to financial transactions
ALTER TABLE public.company_financial_transactions 
ADD COLUMN natureza_contabil text NOT NULL DEFAULT 'operacional';

-- Add natureza_contabil to categorization rules (output type expanded)  
ALTER TABLE public.company_categorization_rules
ADD COLUMN natureza_contabil text NULL;