-- Add directory column for ENTRADAS (fiscal entries/purchases)
ALTER TABLE public.companies 
ADD COLUMN IF NOT EXISTS diretorio_entradas TEXT;