-- Add sem_imposto column to company_tax_documents table
ALTER TABLE public.company_tax_documents 
ADD COLUMN sem_imposto boolean DEFAULT false;