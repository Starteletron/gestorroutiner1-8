-- Add arquivo_url column to fiscal_pendencies for file attachments
ALTER TABLE public.fiscal_pendencies 
ADD COLUMN arquivo_url TEXT;