-- Add directory column for SAÍDAS (fiscal outputs/sales)
ALTER TABLE public.companies 
ADD COLUMN IF NOT EXISTS diretorio_saidas TEXT;