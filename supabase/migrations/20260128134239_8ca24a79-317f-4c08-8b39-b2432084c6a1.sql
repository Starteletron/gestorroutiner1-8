-- Add directory column for installments/parcelamentos
ALTER TABLE public.companies 
ADD COLUMN IF NOT EXISTS diretorio_parcelamentos TEXT;