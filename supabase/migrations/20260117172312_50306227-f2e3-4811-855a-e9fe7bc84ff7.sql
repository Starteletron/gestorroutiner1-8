-- Adiciona coluna para diretório de notas fiscais
ALTER TABLE public.companies 
ADD COLUMN IF NOT EXISTS diretorio_notas_fiscais TEXT;