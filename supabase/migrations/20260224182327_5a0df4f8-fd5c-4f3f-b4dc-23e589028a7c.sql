-- Add installment column to sales table
ALTER TABLE public.sales ADD COLUMN IF NOT EXISTS parcelas INTEGER NOT NULL DEFAULT 1;