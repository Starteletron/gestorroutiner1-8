-- Add NBS (Nomenclatura Brasileira de Serviços) column to tomadores table
ALTER TABLE public.tomadores ADD COLUMN IF NOT EXISTS nbs VARCHAR(20);