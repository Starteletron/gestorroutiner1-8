-- Add capital_inicial field to companies table
ALTER TABLE public.companies
ADD COLUMN capital_inicial DECIMAL(15, 2) NULL;