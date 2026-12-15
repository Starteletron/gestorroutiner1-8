-- Add directory column for processual (legal processes) folder
ALTER TABLE public.companies 
ADD COLUMN IF NOT EXISTS diretorio_processual TEXT;